import { after } from "next/server";
import { processOutbox } from "./index";

/** Lance l'envoi des messages juste après la réponse (sans faire attendre l'utilisateur). */
export function kickOutbox() {
  try {
    after(() => processOutbox().then(() => undefined));
  } catch {
    void processOutbox();
  }
}
