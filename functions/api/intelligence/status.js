// Public capability status only; never expose configuration, credentials, or provider URLs.
// Live inference is intentionally locked until server authentication, quota reservation and
// the Owner-approved provider contract are integrated and tested.
export function onRequestGet() {
  return Response.json({cloud:"locked",angel:"locked",reason:"activation_pending"},{headers:{"Cache-Control":"no-store"}});
}
