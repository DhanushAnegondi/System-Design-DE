INSERT INTO seen (topic, kafka_partition, kafka_offset)
VALUES ('rides', 3, 1204337)
ON CONFLICT (topic, kafka_partition, kafka_offset) DO NOTHING
RETURNING kafka_offset
