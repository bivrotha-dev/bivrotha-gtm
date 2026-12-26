# Bivrotha GTM server-side tag

> **Status: maintained, not developed.** It keeps working and gets fixes; no new features are planned.

A Google Tag Manager server-container tag that forwards events to Bivrotha's generic inbound connector.

## Install

In a server container: Templates > Tag Templates > New > Import, and choose `template.tpl`.

## Configure

1. Register a generic connector source with its mapping (management API):

   ```bash
   curl -s -X POST "https://app.bivrotha.com/api/v1/connectors" -H "Authorization: Bearer $BV_TOKEN" -H 'content-type: application/json' -d "{
     \"orgId\":\"$BV_ORG\",\"connector\":\"generic\",\"sourceKey\":\"gtm\",\"propertyId\":\"$BV_PROPERTY\",\"secret\":\"<random secret>\",
     \"purposes\":[\"analytics\"],
     \"mapping\":{\"event_name\":\"$.evt\",\"subject\":\"$.user.id\",\"email\":\"$.user.mail\",\"event_id\":\"$.id\",\"occurred_at\":\"$.ts\",\"attr.props\":\"$.props\"}}"
   ```

2. In the tag, set the connector URL (`https://edge.bivrotha.com/v1/connectors/generic?source=gtm`) and the same secret.

The GTM sandbox cannot compute HMAC, so the tag sends the secret in `X-Bivrotha-Secret` over TLS; the generic connector accepts it as an alternative to `X-Signature` (HMAC over `X-Timestamp.body`). Fire the tag only for consented events; the purposes registered on the source are applied to everything it receives.

## Status

Events arrive through the generic connector at `POST https://edge.bivrotha.com/v1/connectors/generic`.

## Documentation

- [Sources](https://bivrotha.com/docs/concepts/sources)
- [Purposes and consent](https://bivrotha.com/docs/concepts/purposes)
- [Known issues](https://bivrotha.com/docs/known-issues)
- Changelog: https://bivrotha.com/docs/changelog

## License

Apache-2.0.

This repository is a read-only mirror of the package in the Bivrotha monorepo. Open issues [here](https://github.com/bivrotha-dev/bivrotha-gtm/issues/new?template=sdk.yml); changes land upstream and sync automatically.
