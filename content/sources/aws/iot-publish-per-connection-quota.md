---
id: aws--iot-publish-per-connection-quota
tool: aws
claim: "AWS IoT Core allows 100 publish requests a second per connection, inbound and outbound together, and discards the excess."
url: https://docs.aws.amazon.com/general/latest/gr/iot-core.html
version: "unversioned site (AWS documentation)"
fetched: 2026-11-28
quote: "restricts each client connection to a maximum number of inbound and outbound publish requests per second. This limit includes messages sent to offline persistent session and messages sent via SendDirectMessage. Publish requests that exceed that quota are discarded. 100 100"
answers: [G16]
---
