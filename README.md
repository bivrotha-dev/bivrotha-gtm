# Bivrotha GTM server-side tag

Import `template.tpl` in a server container (Templates > Tag Templates > New > Import).
Set the connector URL (`/v1/connectors/generic?source=<id>`) and the secret.

Create the generic source with this mapping: `event_name=$.evt`, `subject=$.user.id`,
`email=$.user.mail`, `event_id=$.id`, `occurred_at=$.ts`, `attr.props=$.props`.

The GTM sandbox cannot compute HMAC, so the tag sends the secret in `X-Bivrotha-Secret`
(TLS only); `Generic.Verify` accepts it as an alternative to `X-Signature` (HMAC over `X-Timestamp.body`).
