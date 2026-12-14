import { competitionApi } from "../lib/competition-server.mjs";
import { pictureApi } from "../lib/profile-pictures-server.mjs";
import { chatApi } from "../lib/chat-server.mjs";
import { friendsApi } from "../lib/friends-server.mjs";
import { accountApi } from "../lib/accounts-server.mjs";
import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

const worker = {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    const accountResponse = await accountApi(request, env);
    if(accountResponse)return accountResponse;
    const friendsResponse = await friendsApi(request, env);
    if(friendsResponse)return friendsResponse;
    const chatResponse = await chatApi(request, env);
    if(chatResponse)return chatResponse;
    const pictureResponse = await pictureApi(request, env);
    if(pictureResponse)return pictureResponse;
    const competitionResponse = await competitionApi(request, env);
    if(competitionResponse)return competitionResponse;
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    return runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx));
  },
};

export default worker;
