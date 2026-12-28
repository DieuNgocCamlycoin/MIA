// Deny by default. Do not forward user text or call any model until activation gate passes.
export function onRequestPost() {
  return Response.json({error:"activation_pending"},{status:503,headers:{"Cache-Control":"no-store"}});
}
