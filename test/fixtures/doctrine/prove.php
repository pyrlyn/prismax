<?php
declare(strict_types=1);

use Doctrine\DBAL\DriverManager;
use Doctrine\ORM\EntityManager;
use Doctrine\ORM\ORMSetup;
use Doctrine\ORM\Tools\SchemaTool;
use Prismax\Doctrine\Entity\Account;
use Prismax\Doctrine\Entity\Marker;

function same(mixed $expected, mixed $actual, string $why): void
{
    if ($expected !== $actual) {
        throw new RuntimeException($why . ': expected ' . var_export($expected, true) . ', got ' . var_export($actual, true));
    }
}

if (count($argv) !== 2 || !is_dir($argv[1]) || !in_array('sqlite', PDO::getAvailableDrivers(), true)) {
    throw new RuntimeException('usage: php prove.php DIRECTORY; pdo_sqlite is required');
}
require __DIR__ . '/vendor/autoload.php';
same('3.8.0', Composer\InstalledVersions::getPrettyVersion('doctrine/orm'), 'locked Doctrine release');
require $argv[1] . '/Account.php';
require $argv[1] . '/Marker.php';

$config = ORMSetup::createAttributeMetadataConfiguration([$argv[1]], true);
$config->enableNativeLazyObjects(true);
$connection = DriverManager::getConnection(['driver' => 'pdo_sqlite', 'memory' => true], $config);
$entityManager = new EntityManager($connection, $config);
$account = $entityManager->getClassMetadata(Account::class);
$marker = $entityManager->getClassMetadata(Marker::class);
same('group', $account->getTableName(), 'quoted reserved table name');
same('account-id', $account->getColumnName('id'), 'mapped identifier column');
same('display-name', $account->getColumnName('label'), 'mapped text column');
same(['id'], $account->getIdentifierFieldNames(), 'account identifier');
same(['id'], $marker->getIdentifierFieldNames(), 'assigned identifier');

(new SchemaTool($entityManager))->createSchema([$account, $marker]);
$default = "O'Reilly \\ \$local\nSecond";
$a = new Account();
same($default, $a->label, 'escaped PHP property default');
same(null, $a->note, 'nullable property default');
$m = new Marker();
$m->id = 'chosen';
$entityManager->persist($a);
$entityManager->persist($m);
$entityManager->flush();
$id = $a->id;
if (!is_int($id) || $id < 1) {
    throw new RuntimeException('An autoincremented SQLite ID was not hydrated.');
}
$entityManager->clear();
$fetched = $entityManager->find(Account::class, $id);
same($default, $fetched?->label, 'Doctrine hydration of mapped default');
same(true, $fetched?->active, 'Doctrine bool hydration');
same(1.25, $fetched?->score, 'Doctrine float hydration');
same(null, $fetched?->note, 'Doctrine nullable hydration');
same(-3, $entityManager->find(Marker::class, 'chosen')?->weight, 'Doctrine assigned ID and integer default');

$connection->executeStatement('INSERT INTO "group" DEFAULT VALUES');
same($default, $connection->fetchOne('SELECT "display-name" FROM "group" ORDER BY "account-id" DESC LIMIT 1'),
    'SchemaTool persists the quoted SQL literal default even without Doctrine UnitOfWork');
echo "PASS: Doctrine attribute metadata, SchemaTool and SQLite persisted/read both entities\n";
