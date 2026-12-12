import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const APP_REDIRECT_URL = (() => {
  const configured = Deno.env.get("INSTAGRAM_APP_REDIRECT_URL") ?? "";
  if (!configured) return "https://studio-nexus-seven.vercel.app/";
  try {
    const host = new URL(configured).hostname;
    if (
      host === "nagarajbiradar95.github.io" ||
      host === "studio-nexus-nagarajbiradar95-5611.vercel.app" ||
      host === "studio-nexus-g8ziniqsz-nagarajbiradar95-5611.vercel.app"
    ) {
      return "https://studio-nexus-seven.vercel.app/";
    }
  } catch { /* Invalid optional URL falls back to the deployed app. */ }
  return configured;
})();
const REDIRECT_URI = SUPABASE_URL + "/functions/v1/instagram-integration";
const ALLOWED_ORIGINS = new Set([
  "https://studio-nexus-hq.vercel.app",
  "https://studio-nexus-seven.vercel.app",
  "https://studio-nexus-9w7beyhm-nagarajbiradar95-5611.vercel.app",
]);
const AUTHORIZE_URL = "https://www.facebook.com/dialog/oauth";
const TOKEN_URL = "https://graph.facebook.com/v27.0/oauth/access_token";
const GRAPH_URL = "https://graph.facebook.com/v27.0";
const LOGIN_CONFIG_ID = env("INSTAGRAM_LOGIN_CONFIG_ID") || "1979808212992755";

function env(name: string): string { return Deno.env.get(name) ?? ""; }
const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
function applyCors(response: Response, req: Request): Response {
  const origin = req.headers.get("Origin") || "";
  const headers = new Headers(response.headers);
  headers.append("Vary", "Origin");
  if (ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
  } else {
    headers.delete("Access-Control-Allow-Origin");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function b64url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function bytesFromB64(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return b64url(new Uint8Array(digest));
}
async function encryptionKey(): Promise<CryptoKey> {
  const raw = bytesFromB64(env("INSTAGRAM_TOKEN_ENCRYPTION_KEY"));
  if (raw.length !== 32) throw new Error("INSTAGRAM_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  return await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
async function encryptToken(token: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptionKey(), new TextEncoder().encode(token));
  return b64url(iv) + "." + b64url(new Uint8Array(ciphertext));
}
async function decryptToken(value: string): Promise<string> {
  const parts = value.split(".");
  if (!parts[0] || !parts[1]) throw new Error("Stored Instagram token has an invalid encrypted format.");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytesFromB64(parts[0]) }, await encryptionKey(), bytesFromB64(parts[1]));
  return new TextDecoder().decode(plain);
}
function adminClient() {
  const key = env("SUPABASE_SERVICE_ROLE_KEY") || (() => {
    try { const keys = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}"); return keys.default || Object.values(keys)[0] as string || ""; }
    catch { return ""; }
  })();
  if (!SUPABASE_URL || !key) throw new Error("Supabase server credentials are not configured.");
  return createClient(SUPABASE_URL, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
function publishableKey(): string {
  if (env("SUPABASE_ANON_KEY")) return env("SUPABASE_ANON_KEY");
  try { const keys = JSON.parse(env("SUPABASE_PUBLISHABLE_KEYS") || "{}"); return keys.default || Object.values(keys)[0] as string || ""; }
  catch { return ""; }
}
async function requireUser(req: Request) {
  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) throw new Error("Sign in to Creator HQ first.");
  const key = publishableKey();
  if (!key) throw new Error("Supabase publishable key is unavailable in the Edge Function.");
  const client = createClient(SUPABASE_URL, key, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error("Your Creator HQ session is invalid. Sign in again.");
  return data.user;
}
function redirectToApp(status: string, message?: string) {
  const url = new URL(APP_REDIRECT_URL);
  url.searchParams.set("instagram", status);
  if (message) url.searchParams.set("message", message.slice(0, 180));
  return Response.redirect(url.toString(), 302);
}
function requiredInstagramSecrets() {
  return !!(env("INSTAGRAM_APP_ID") && env("INSTAGRAM_APP_SECRET") && env("INSTAGRAM_TOKEN_ENCRYPTION_KEY"));
}
async function startConnection(userId: string) {
  if (!requiredInstagramSecrets()) {
    return json({
      error: "Instagram setup is incomplete. Add INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET and INSTAGRAM_TOKEN_ENCRYPTION_KEY to Supabase Edge Function Secrets.",
      redirect_uri: REDIRECT_URI,
    }, 424);
  }
  const state = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const stateHash = await sha256(state);
  const admin = adminClient();
  const { error } = await admin.rpc("instagram_store_oauth_state", {
    p_state_hash: stateHash,
    p_user_id: userId,
    p_expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  });
  if (error) return json({ error: "Could not start a secure Instagram authorization session." }, 500);

  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: env("INSTAGRAM_APP_ID"),
    config_id: LOGIN_CONFIG_ID,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    state,
    display: "popup",
    prompt: "login",
    scope: "instagram_basic,instagram_manage_insights,instagram_content_publish,pages_show_list,pages_read_engagement",
    auth_type: "rerequest",
  }).toString();
  return json({ authorization_url: url.toString(), redirect_uri: REDIRECT_URI });
}
async function exchangeCode(code: string) {
  const url = new URL(TOKEN_URL);
  url.search = new URLSearchParams({
    client_id: env("INSTAGRAM_APP_ID"),
    client_secret: env("INSTAGRAM_APP_SECRET"),
    redirect_uri: REDIRECT_URI,
    code,
  }).toString();
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error(data.error?.message || data.error_description || "Meta authorization code exchange failed.");
  return data;
}
async function exchangeLongLivedToken(shortToken: string) {
  const url = new URL(GRAPH_URL + "/access_token");
  url.search = new URLSearchParams({
    grant_type: "ig_exchange_token",
    client_secret: env("INSTAGRAM_APP_SECRET"),
    access_token: shortToken,
  }).toString();
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error(data.error?.message || "Could not exchange the Instagram token for a long-lived token.");
  return data;
}
async function graphGet(path: string, token: string) {
  const url = new URL(GRAPH_URL + path);
  url.searchParams.set("access_token", token);
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) {
    const graphError = data?.error || {};
    const details = [
      "HTTP " + response.status,
      graphError.code != null ? "code " + graphError.code : null,
      graphError.error_subcode != null ? "subcode " + graphError.error_subcode : null,
      graphError.type || null,
    ].filter(Boolean).join(", ");
    throw new Error("Meta Graph API (" + details + "): " + (graphError.message || "Instagram Graph API request failed."));
  }
  return data;
}
async function handleCallback(req: Request) {
  const url = new URL(req.url);
  const providerError = url.searchParams.get("error_description") || url.searchParams.get("error");
  if (providerError) return redirectToApp("error", providerError);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  if (!code || !state) return redirectToApp("error", "Instagram did not return an authorization code and state.");
  if (!requiredInstagramSecrets()) return redirectToApp("error", "Instagram integration secrets are not configured in Supabase.");

  const admin = adminClient();
  const stateHash = await sha256(state);
  const { data: stateRows, error: stateError } = await admin.rpc("instagram_get_oauth_state", { p_state_hash: stateHash });
  const stateRow = stateRows?.[0] || null;
  if (stateError || !stateRow || new Date(stateRow.expires_at).getTime() < Date.now()) {
    if (stateRow) await admin.rpc("instagram_delete_oauth_state", { p_state_hash: stateHash });
    return redirectToApp("error", "The Instagram connection request expired. Start Connect Instagram again.");
  }
  await admin.rpc("instagram_delete_oauth_state", { p_state_hash: stateHash });

  const tokenData = await exchangeCode(code);
  const token = String(tokenData.access_token);
  let grantedScopes: string[] = String(tokenData.scope || "").split(/[\s,]+/).filter(Boolean);
  try {
    const permissionData = await graphGet("/me/permissions", token);
    const actualScopes = (permissionData.data || [])
      .filter((permission: any) => permission.status === "granted")
      .map((permission: any) => String(permission.permission));
    if (actualScopes.length) grantedScopes = actualScopes;
  } catch (error) {
    console.warn("Could not read granted Instagram permissions:", error instanceof Error ? error.message : String(error));
  }
  const assigned = await graphGet("/me/assigned_instagram_accounts?fields=id,username&limit=100", token);
  const accounts = assigned.data || [];
  if (!accounts.length) throw new Error("No Instagram accounts are assigned to this Meta login configuration. Add your Instagram professional account as an asset in the configuration and try again.");

  const expiresAt = new Date(Date.now() + Number(tokenData.expires_in || 315360000) * 1000).toISOString();
  const now = new Date().toISOString();
  const encrypted = await encryptToken(token);
  const connectedNames: string[] = [];

  for (const account of accounts) {
    const profile = await graphGet("/" + encodeURIComponent(String(account.id)) + "?fields=id,username,followers_count,follows_count,media_count", token);
    const instagramUserId = String(profile.id || account.id);
    const connectionRow = {
      user_id: stateRow.user_id,
      instagram_user_id: instagramUserId,
      username: profile.username || account.username || "Instagram account",
      account_type: profile.account_type || null,
      profile_picture_url: null,
      biography: profile.biography || null,
      website: profile.website || null,
      followers_count: Number(profile.followers_count || 0),
      follows_count: Number(profile.follows_count || 0),
      media_count: Number(profile.media_count || 0),
      granted_scopes: grantedScopes,
      connected_at: now,
      token_expires_at: expiresAt,
      last_synced_at: null,
      updated_at: now,
    };
    const { data: saved, error: saveError } = await admin.from("instagram_connections")
      .upsert(connectionRow, { onConflict: "user_id,instagram_user_id" })
      .select("id").single();
    if (saveError || !saved) throw new Error("Instagram authorized, but Creator HQ could not save @" + (profile.username || account.username || "account") + ".");
    const { error: tokenError } = await admin.rpc("instagram_store_token", {
      p_connection_id: saved.id,
      p_user_id: stateRow.user_id,
      p_encrypted_access_token: encrypted,
      p_expires_at: expiresAt,
    });
    if (tokenError) throw new Error("Instagram connected, but its secure token could not be saved.");
    connectedNames.push("@" + (profile.username || account.username || instagramUserId));
  }
  return redirectToApp("connected", connectedNames.join(", ") + " connected");
}
async function connectionStatus(userId: string) {
  const admin = adminClient();
  const [{ data: accounts, error: accountError }, { data: posts, count: postCount, error: postsError }] = await Promise.all([
    admin.from("instagram_connections")
      .select("id,instagram_user_id,username,account_type,profile_picture_url,biography,website,followers_count,follows_count,media_count,account_insights,granted_scopes,connected_at,token_expires_at,last_synced_at")
      .eq("user_id", userId).order("connected_at"),
    admin.from("instagram_posts")
      .select("id,title,content_type,status,published_at,scheduled_at,instagram_url,likes,comments,views,reach,shares,saves,metrics_updated_at,thumbnail_url,is_api_imported", { count: "exact" })
      .eq("user_id", userId).order("published_at", { ascending: false, nullsFirst: false }).limit(20),
  ]);
  if (accountError) return json({ error: "Could not read Instagram connection status." }, 500);
  if (postsError) return json({ error: "Instagram is connected, but saved post details could not be loaded." }, 500);
  return json({
    connected: !!accounts?.length,
    connection_count: accounts?.length || 0,
    accounts: accounts || [],
    post_count: postCount || 0,
    recent_posts: posts || [],
  });
}
function metricValue(payload: any, metric: string): number | null {
  const item = (payload?.data || []).find((entry: any) => entry.name === metric);
  if (!item) return null;
  if (typeof item.value === "number") return item.value;
  if (Array.isArray(item.values) && item.values.length) {
    const value = item.values[item.values.length - 1]?.value;
    if (typeof value === "number") return value;
  }
  return null;
}
function metricMap(payload: any): Record<string, number> {
  const metrics: Record<string, number> = {};
  for (const item of payload?.data || []) {
    const name = String(item?.name || "");
    if (!name) continue;
    const value = metricValue({ data: [item] }, name);
    if (value !== null) metrics[name] = value;
  }
  return metrics;
}
async function tryMediaMetric(mediaId: string, metric: string, token: string): Promise<number | null> {
  try {
    const result = await graphGet("/" + encodeURIComponent(mediaId) + "/insights?metric=" + encodeURIComponent(metric), token);
    return metricValue(result, metric);
  } catch (error) {
    console.warn("Instagram insight unavailable:", metric, error instanceof Error ? error.message : String(error));
    return null;
  }
}
async function syncAccount(userId: string, connectionId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(connectionId)) return json({ error: "Provide a valid Instagram connection ID." }, 400);
  const admin = adminClient();
  const { data: connection } = await admin.from("instagram_connections").select("*")
    .eq("id", connectionId).eq("user_id", userId).maybeSingle();
  if (!connection) return json({ error: "Instagram account is not connected to this Creator HQ account." }, 404);
  const { data: tokenRows } = await admin.rpc("instagram_get_token", { p_connection_id: connectionId, p_user_id: userId });
  const tokenRow = tokenRows?.[0] || null;
  if (!tokenRow) return json({ error: "The saved Instagram token is missing. Reconnect Instagram." }, 404);
  const accessToken = await decryptToken(tokenRow.encrypted_access_token);
  let grantedScopes: string[] = Array.isArray(connection.granted_scopes) ? connection.granted_scopes : [];
  try {
    const permissionData = await graphGet("/me/permissions", accessToken);
    const actualScopes = (permissionData.data || [])
      .filter((permission: any) => permission.status === "granted")
      .map((permission: any) => String(permission.permission));
    if (actualScopes.length) grantedScopes = actualScopes;
  } catch (error) {
    console.warn("Could not refresh Instagram permissions:", error instanceof Error ? error.message : String(error));
  }
  const hasInsightsPermission = grantedScopes.includes("instagram_manage_insights");
  const media = await graphGet("/" + encodeURIComponent(String(connection.instagram_user_id)) + "/media?fields=id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count&limit=50", accessToken);
  let profile: any = { username: connection.username || null };
  try {
    profile = await graphGet("/" + encodeURIComponent(String(connection.instagram_user_id)) + "?fields=id,username,followers_count,follows_count,media_count", accessToken);
  } catch (error) {
    console.warn("Instagram profile insights unavailable:", error instanceof Error ? error.message : String(error));
  }
  const now = new Date().toISOString();
  let accountInsights: Record<string, any> = connection.account_insights && typeof connection.account_insights === "object"
    ? connection.account_insights : {};
  if (hasInsightsPermission) {
    try {
      const accountReport = await graphGet(
        "/" + encodeURIComponent(String(connection.instagram_user_id)) +
        "/insights?metric=reach,views,accounts_engaged,total_interactions,profile_views&period=days_28",
        accessToken,
      );
      accountInsights = {
        period: "days_28",
        metrics: metricMap(accountReport),
        permission_status: "granted",
        fetched_at: now,
        error: null,
      };
    } catch (error) {
      accountInsights = {
        ...accountInsights,
        period: "days_28",
        permission_status: "granted",
        checked_at: now,
        error: error instanceof Error ? error.message : String(error),
      };
      console.warn("Instagram account insights unavailable:", error instanceof Error ? error.message : String(error));
    }
  } else {
    accountInsights = {
      ...accountInsights,
      period: "days_28",
      permission_status: "missing",
      missing_permissions: ["instagram_manage_insights"],
      checked_at: now,
    };
  }
  const profileUpdate: Record<string, any> = {
    username: profile.username || connection.username,
    account_type: profile.account_type || connection.account_type,
    profile_picture_url: connection.profile_picture_url,
    media_count: Number(profile.media_count ?? connection.media_count ?? 0),
    account_insights: accountInsights,
    granted_scopes: grantedScopes,
    last_synced_at: now,
    updated_at: now,
  };
  if (typeof profile.followers_count === "number") profileUpdate.followers_count = profile.followers_count;
  if (typeof profile.follows_count === "number") profileUpdate.follows_count = profile.follows_count;
  const { error: profileError } = await admin.from("instagram_connections").update(profileUpdate).eq("id", connectionId).eq("user_id", userId);
  if (profileError) return json({ error: "Instagram data was fetched, but profile details could not be saved." }, 500);
  const items = media.data || [];
  let savedCount = 0, insightCount = 0;
  for (const item of items) {
    const mediaType = String(item.media_product_type || item.media_type || "").toUpperCase();
    const contentType = mediaType === "REELS" || mediaType === "VIDEO" ? "Reel" : mediaType === "CAROUSEL_ALBUM" ? "Carousel" : "Post";
    const caption = String(item.caption || "");
    const hashtags = (caption.match(/#[\p{L}\p{N}_]+/gu) || []).join(" ");
    const { data: existingPost, error: existingPostError } = await admin.from("instagram_posts")
      .select("id,project_id,status,verification_status,scheduled_at,published_at")
      .eq("user_id", userId).eq("instagram_media_id", String(item.id)).maybeSingle();
    if (existingPostError) return json({ error: "Instagram media was fetched, but its existing Studio Nexus record could not be checked: " + existingPostError.message }, 500);
    const row: Record<string, any> = {
      user_id: userId, project_id: existingPost?.project_id || null,
      title: caption.slice(0, 180) || contentType + " from @" + (profile.username || connection.username),
      content_type: contentType, status: "Published", scheduled_at: existingPost?.scheduled_at || null,
      published_at: item.timestamp || null,
      instagram_url: item.permalink || null, caption: caption || null, hashtags: hashtags || null,
      likes: Number(item.like_count || 0), comments: Number(item.comments_count || 0),
      instagram_media_id: String(item.id), media_type: item.media_type || null,
      media_url: item.media_url || null, thumbnail_url: item.thumbnail_url || null,
      is_api_imported: true, verification_status: "verified", last_meta_sync_at: now,
      sync_error: null, updated_at: now,
    };
    let hasInsights = false;
    if (contentType === "Reel" && hasInsightsPermission) {
      const metrics = await Promise.all(["views", "reach", "likes", "comments", "shares", "saved"].map(async metric => [metric, await tryMediaMetric(String(item.id), metric, accessToken)] as const));
      for (const [metric, value] of metrics) {
        if (value === null) continue;
        row[metric === "saved" ? "saves" : metric] = value;
        insightCount++;
        hasInsights = true;
      }
    }
    if (hasInsights) row.metrics_updated_at = now;
    const { data: savedPost, error } = await admin.from("instagram_posts")
      .upsert(row, { onConflict: "user_id,instagram_media_id" })
      .select("id,project_id").single();
    if (error || !savedPost) return json({ error: "Instagram media was fetched, but saving a post failed: " + (error?.message || "Saved row was not returned."), fetched_media: items.length, imported_media: savedCount }, 500);
    if (!existingPost || existingPost.status !== "Published" || existingPost.verification_status !== "verified") {
      const { error: historyError } = await admin.from("publication_history").insert({
        user_id: userId, project_id: savedPost.project_id || null,
        source_table: "instagram_posts", source_record_id: savedPost.id,
        platform: "Instagram", event_type: "platform_verified",
        previous_status: existingPost?.status || null, new_status: "Published",
        scheduled_at: existingPost?.scheduled_at || null,
        published_at: item.timestamp || null,
        external_post_id: String(item.id), external_url: item.permalink || null,
        details: { source: "meta_graph_api", media_type: item.media_type || null, content_type: contentType },
      });
      if (historyError) console.warn("Instagram post verified, but publishing history could not be written:", historyError.message);
    }
    savedCount++;
  }
  return json({
    synced: true,
    username: profile.username || connection.username,
    followers_count: typeof profile.followers_count === "number" ? profile.followers_count : null,
    imported_media: savedCount,
    fetched_media: items.length,
    reels_with_insights: insightCount,
    insights_permission_requested: true,
    insights_permission_granted: hasInsightsPermission,
    granted_scopes: grantedScopes,
    account_insights: accountInsights,
    synced_at: now,
  });
}

async function disconnect(userId: string, connectionId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(connectionId)) return json({ error: "Provide a valid Instagram connection ID." }, 400);
  const admin = adminClient();
  const { data, error } = await admin.from("instagram_connections").delete()
    .eq("id", connectionId).eq("user_id", userId).select("id").maybeSingle();
  if (error) return json({ error: "Could not disconnect this Instagram account." }, 500);
  if (!data) return json({ error: "Instagram connection was not found." }, 404);
  return json({ disconnected: true });
}
async function handleRequest(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method === "GET") {
    const url = new URL(req.url);
    if (url.searchParams.has("code") || url.searchParams.has("error")) {
      try { return await handleCallback(req); }
      catch (e) { console.error("Instagram OAuth callback failed:", e instanceof Error ? e.message : String(e)); return redirectToApp("error", e instanceof Error ? e.message : "Instagram authorization failed."); }
    }
    if (url.searchParams.get("health") === "1") return json({ ok: true, service: "instagram-integration" });
    return json({ error: "Use the authenticated POST action endpoint." }, 405);
  }
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const body = await req.json();
    const user = await requireUser(req);
    switch (body.action) {
      case "start": return await startConnection(user.id);
      case "status": return await connectionStatus(user.id);
      case "sync": return await syncAccount(user.id, String(body.connection_id || ""));
      case "disconnect": return await disconnect(user.id, String(body.connection_id || ""));
      default: return json({ error: "Unknown action." }, 400);
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : "Instagram integration request failed.";
    console.error("Instagram integration request failed:", message);
    const status = /Sign in|session is invalid|authorization/i.test(message) ? 401 : /API access blocked|permission/i.test(message) ? 403 : 500;
    return json({ error: message }, status);
  }
}

Deno.serve(async (req: Request) => {
  const response = await handleRequest(req);
  return applyCors(response, req);
});
