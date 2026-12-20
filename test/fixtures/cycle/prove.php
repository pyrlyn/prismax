<?php
declare(strict_types=1);

use Cycle\Database\Config;
use Cycle\Database\DatabaseManager;
use Cycle\ORM\EntityManager;
use Cycle\ORM\Factory;
use Cycle\ORM\ORM;
use Cycle\ORM\Schema;
use Prismax\Cycle\Entity\Account;
use Prismax\Cycle\Entity\Marker;

function expectSame(mixed $expected, mixed $actual, string $message): void
{
    if ($expected !== $actual) {
        throw new RuntimeException($message . ': ' . var_export($actual, true));
    }
}

if (count($argv) !== 2 || !in_array('sqlite', PDO::getAvailableDrivers(), true)) {
    throw new RuntimeException('Expected the generated path and pdo_sqlite');
}
require __DIR__ . '/vendor/autoload.php';
expectSame('v2.19.1', Composer\InstalledVersions::getPrettyVersion('cycle/orm'), 'locked Cycle ORM version');
require $argv[1] . '/Entity/Account.php';
require $argv[1] . '/Entity/Marker.php';
$schema = require $argv[1] . '/schema.php';

$dbal = new DatabaseManager(new Config\DatabaseConfig([
    'default' => 'default',
    'databases' => ['default' => ['connection' => 'fixture']],
    'connections' => ['fixture' => new Config\SQLiteDriverConfig(connection: new Config\SQLite\MemoryConnectionConfig())],
]));
$db = $dbal->database('default');
$db->execute('CREATE TABLE "group" ("account-id" INTEGER PRIMARY KEY AUTOINCREMENT, "display-name" TEXT NOT NULL, active INTEGER NOT NULL, score REAL, note TEXT)');
$db->execute('CREATE TABLE markers (code TEXT PRIMARY KEY NOT NULL, weight INTEGER NOT NULL)');

expectSame('group', $schema->define(Account::class, Schema::TABLE), 'mapped table');
expectSame('account-id', $schema->define(Account::class, Schema::COLUMNS)['id'], 'mapped primary key column');

$orm = new ORM(new Factory($dbal), $schema);
$account = new Account();
$account->label = 'Test $buffer 雪';
$account->active = false;
$account->score = 1.25;
$marker = new Marker();
$marker->code = 'assigned';
$marker->weight = -3;
$em = new EntityManager($orm);
$em->persist($account)->persist($marker)->run();
if (!is_int($account->id) || $account->id <= 0) {
    throw new RuntimeException('Cycle did not hydrate the generated SQLite ID.');
}

// A second heap ensures this exercises database fetch/hydration, not the object cache.
$fresh = new ORM(new Factory($dbal), $schema);
$row = $fresh->getRepository(Account::class)->findByPK($account->id);
$other = $fresh->getRepository(Marker::class)->findByPK('assigned');
expectSame($account->label, $row?->label, 'mapped text hydration');
expectSame(false, $row?->active, 'Boolean hydration');
expectSame(1.25, $row?->score, 'Float hydration');
expectSame(null, $row?->note, 'nullable hydration');
expectSame(-3, $other?->weight, 'assigned ID and Int hydration');
$row->label = 'Updated';
$row->score = null;
(new EntityManager($fresh))->persist($row)->run();
$reread = new ORM(new Factory($dbal), $schema);
$updated = $reread->getRepository(Account::class)->findByPK($account->id);
expectSame('Updated', $updated?->label, 'update reread from SQLite');
expectSame(null, $updated?->score, 'updated nullable field');
expectSame('Updated', $db->query('SELECT "display-name" FROM "group"')->fetchColumn(), 'physical mapped column');
(new EntityManager($reread))->delete($updated)->run();
$after = new ORM(new Factory($dbal), $schema);
expectSame(null, $after->getRepository(Account::class)->findByPK($account->id), 'absence after delete');
echo "PASS: Prisma 8-generated Cycle Schema and actual SQLite CRUD\n";
