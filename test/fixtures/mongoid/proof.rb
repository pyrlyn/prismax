require "mongoid"
require "securerandom"
require File.join(ARGV.fetch(0), "models.rb")
port = Integer(ENV.fetch("PRISMAX_MONGODB_PORT"))
db = "prismax_mongoid_" + SecureRandom.hex(8)
uri = "mongodb://prismax_e2e:prismax_e2e@127.0.0.1:#{port}/#{db}?authSource=admin&directConnection=true"
Mongoid.configure { |c| c.clients[:default] = { uri: uri } }
klass = PrismaxGenerated::Document_Member
begin
  klass.mongo_client.database.command(ping: 1)
  id = klass.create!(field_displayName: "before", field_enabled: false).id
  raise "ObjectId" unless id.is_a?(BSON::ObjectId)
  first = klass.find(id)
  raise "read" unless first.field_displayName == "before" && first.field_enabled == false && first.field_rating.nil?
  first.update!(field_displayName: "after", field_enabled: true, field_rating: 1.25)
  again = klass.find(id)
  raw = klass.collection.find(_id: id).first
  raise "reread or mapping" unless again.field_displayName == "after" && again.field_enabled == true &&
    raw["_id"].is_a?(BSON::ObjectId) && raw["display_name"] == "after" &&
    !raw.key?("field_displayName") && raw["rating"].is_a?(Float) && raw["rating"] == 1.25
  again.destroy!
  raise "delete" if klass.where(_id: id).exists? || klass.collection.find(_id: id).first
  puts "PASS: generated Mongoid CRUD/reread/raw BSON mapping/deletion against real authenticated MongoDB"
ensure
  klass.mongo_client.database.drop
end
