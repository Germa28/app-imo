// Les navigateurs demandent encore /favicon.ico : on renvoie l'icône aux couleurs de la charte.
export function GET(req: Request) {
  return Response.redirect(new URL("/app-icon/192", req.url), 302);
}
