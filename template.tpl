___INFO___

{
  "type": "TAG",
  "id": "cvt_bivrotha_server",
  "version": 1,
  "displayName": "Bivrotha",
  "description": "Forwards server-side GTM events to a Bivrotha property via the signed generic webhook source.",
  "categories": ["ANALYTICS", "ATTRIBUTION"],
  "containerContexts": ["SERVER"]
}


___TEMPLATE_PARAMETERS___

[
  {"type": "TEXT", "name": "endpoint", "displayName": "Connector URL (https://<host>/v1/connectors/generic?source=<id>)", "simpleValueType": true, "valueValidators": [{"type": "NON_EMPTY"}, {"type": "REGEX", "args": ["^https://.+"]}]},
  {"type": "TEXT", "name": "secret", "displayName": "Signing secret", "simpleValueType": true, "valueValidators": [{"type": "NON_EMPTY"}]}
]


___SANDBOXED_JS_FOR_SERVER___

const getAllEventData = require('getAllEventData');
const sendHttpRequest = require('sendHttpRequest');
const JSON = require('JSON');
const getTimestampMillis = require('getTimestampMillis');
const sha256Sync = require('sha256Sync');

const ev = getAllEventData();
const user = ev.user_id || ev.client_id;
if (!user) { data.gtmOnFailure(); return; }

// Body shape matches the generic source mapping documented in sdk/gtm/README.md.
const body = JSON.stringify({
  id: ev.event_id || sha256Sync(ev.event_name + user + getTimestampMillis(), {outputEncoding: 'hex'}),
  evt: ev.event_name,
  ts: getTimestampMillis() / 1000,
  user: {id: user, mail: ev.user_data && ev.user_data.email_address},
  props: ev
});

// shortcut: GTM sandbox has no HMAC primitive, so the signing secret is sent as
// X-Bivrotha-Secret over TLS and the connector accepts it for GTM sources.
sendHttpRequest(data.endpoint, {
  method: 'POST',
  headers: {'Content-Type': 'application/json', 'X-Bivrotha-Secret': data.secret}
}, body).then(function (r) {
  if (r.statusCode >= 200 && r.statusCode < 300) data.gtmOnSuccess(); else data.gtmOnFailure();
});


___SERVER_PERMISSIONS___

[
  {"instance": {"key": {"publicId": "read_event_data", "versionId": "1"}, "param": [{"key": "eventDataAccess", "value": {"type": 1, "string": "any"}}]}, "clientAnnotations": {"isEditedByUser": true}, "isRequired": true},
  {"instance": {"key": {"publicId": "send_http", "versionId": "1"}, "param": [{"key": "allowedUrls", "value": {"type": 1, "string": "any"}}]}, "clientAnnotations": {"isEditedByUser": true}, "isRequired": true}
]
