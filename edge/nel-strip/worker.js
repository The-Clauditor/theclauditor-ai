// clauditor-ai-nel-strip: the Worker in front of theclauditor.ai.
//
// Cloudflare Pages, which hosts this site, adds two response headers to every page: "nel" and "report-to"
// (Network Error Logging). They ask a visitor's browser to report failed requests to a.nel.cloudflare.com,
// and Pages sends them whatever the zone's own Network Error Logging setting says.
//
// This Worker passes each request to Pages, returns the answer unchanged, and deletes those two headers on
// the way out. It reads nothing from the request, stores nothing and logs nothing.
export default {
  async fetch(request) {
    const answer = await fetch(request);            // the site's own origin: the Pages project
    const out = new Response(answer.body, answer);  // same status, same body, same headers
    out.headers.delete("nel");
    out.headers.delete("report-to");
    return out;
  },
};
