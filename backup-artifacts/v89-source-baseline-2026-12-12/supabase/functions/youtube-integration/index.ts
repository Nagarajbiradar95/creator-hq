import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const APP_REDIRECT_URL = (() => {
  const configured = Deno.env.get("YOUTUBE_APP_REDIRECT_URL") ?? "";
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
const REDIRECT_URI = SUPABASE_URL + "/functions/v1/youtube-integration";
const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const YOUTUBE_READONLY = "https://www.googleapis.com/auth/youtube.readonly";
const ANALYTICS_READONLY = "https://www.googleapis.com/auth/yt-analytics.readonly";
const ALLOWED_ORIGINS = new Set([
  "https://studio-nexus-hq.vercel.app",
  "https://studio-nexus-seven.vercel.app",
  "https://studio-nexus-9w7beyhm-nagarajbiradar95-5611.vercel.app",
]);

function env(name: string): string { return Deno.env.get(name) ?? ""; }
function getPublishableKey(): string {
  const legacy = env("SUPABASE_ANON_KEY");
  if (legacy) return legacy;
  try { const keys = JSON.parse(env("SUPABASE_PUBLISHABLE_KEYS") || "{}"); return keys.default || Object.values(keys)[0] as string || ""; }
  catch { return ""; }
}
function getServiceKey(): string {
  const legacy = env("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try { const keys = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}"); return keys.default || Object.values(keys)[0] as string || ""; }
  catch { return ""; }
}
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
function safeSecretMatch(supplied: string, expected: string): boolean {
  if (!supplied || !expected || supplied.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < supplied.length; i++) mismatch |= supplied.charCodeAt(i) ^ expected.charCodeAt(i);
  return mismatch === 0;
}

function redirectToApp(status: string, message?: string) {
  const url = new URL(APP_REDIRECT_URL);
  url.searchParams.set("youtube", status);
  if (message) url.searchParams.set("message", message.slice(0, 180));
  return Response.redirect(url.toString(), 302);
}
function b64url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function bytesFromB64(value: string): Uint8Array {
  // Stored ciphertext and IV use unpadded Base64URL; normalize before decoding.
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return b64url(new Uint8Array(digest));
}
function adminClient() {
  const key = getServiceKey();
  if (!SUPABASE_URL || !key) throw new Error("Supabase server credentials are not configured.");
  return createClient(SUPABASE_URL, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
async function requireUser(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) throw new Error("Sign in to Studio Nexus first.");
  const key = getPublishableKey();
  if (!key) throw new Error("Supabase publishable key is unavailable in the Edge Function.");
  const client = createClient(SUPABASE_URL, key, {
    global: { headers: { Authorization: auth } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error("Your Studio Nexus session is invalid. Sign in again.");
  return data.user;
}
async function encryptionKey(): Promise<CryptoKey> {
  const raw = bytesFromB64(env("YOUTUBE_TOKEN_ENCRYPTION_KEY"));
  if (raw.length !== 32) throw new Error("YOUTUBE_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  return await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
async function encryptToken(token: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptionKey(), new TextEncoder().encode(token));
  return b64url(iv) + "." + b64url(new Uint8Array(ciphertext));
}
async function decryptToken(value: string): Promise<string> {
  const parts = value.split(".");
  if (!parts[0] || !parts[1]) throw new Error("Stored YouTube token has an invalid encrypted format.");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytesFromB64(parts[0]) },
    await encryptionKey(),
    bytesFromB64(parts[1]),
  );
  return new TextDecoder().decode(plain);
}
async function googleRefreshToken(encrypted: string): Promise<string> {
  const refreshToken = await decryptToken(encrypted);
  const response = await fetch(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env("YOUTUBE_CLIENT_ID"),
      client_secret: env("YOUTUBE_CLIENT_SECRET"),
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error(data.error_description || data.error || "Google token refresh failed. Reconnect YouTube.");
  return data.access_token as string;
}
async function fetchOwnedChannels(accessToken: string) {
  const url = new URL("https://www.googleapis.com/youtube/v3/channels");
  url.searchParams.set("part", "snippet,statistics,contentDetails");
  url.searchParams.set("mine", "true");
  url.searchParams.set("maxResults", "50");
  const response = await fetch(url, { headers: { Authorization: "Bearer " + accessToken } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || "Could not read the YouTube channels for this Google account.");
  return (data.items || []).map((item: any) => ({
    channel_id: item.id,
    channel_title: item.snippet?.title || "Untitled channel",
    description: item.snippet?.description || null,
    custom_url: item.snippet?.customUrl || null,
    thumbnail_url: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || null,
    published_at: item.snippet?.publishedAt || null,
    subscriber_count: item.statistics?.hiddenSubscriberCount ? null : Number(item.statistics?.subscriberCount ?? 0),
    view_count: Number(item.statistics?.viewCount ?? 0),
    video_count: Number(item.statistics?.videoCount ?? 0),
    updated_at: new Date().toISOString(),
    last_synced_at: new Date().toISOString(),
  }));
}
async function handleCallback(req: Request) {
  const url = new URL(req.url);
  const providerError = url.searchParams.get("error");
  if (providerError) return redirectToApp("error", providerError);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  if (!code || !state) return redirectToApp("error", "Google did not return an authorization code.");
  if (!env("YOUTUBE_CLIENT_ID") || !env("YOUTUBE_CLIENT_SECRET") || !env("YOUTUBE_TOKEN_ENCRYPTION_KEY")) {
    return redirectToApp("error", "YouTube integration secrets are not configured in Supabase.");
  }
  const admin = adminClient();
  const stateHash = await sha256(state);
  const { data: stateRow, error: stateError } = await admin.from("youtube_oauth_states").select("*").eq("state_hash", stateHash).maybeSingle();
  if (stateError || !stateRow || new Date(stateRow.expires_at).getTime() < Date.now()) {
    if (stateRow) await admin.from("youtube_oauth_states").delete().eq("state_hash", stateHash);
    return redirectToApp("error", "The Google connection request expired. Start Connect YouTube again.");
  }
  await admin.from("youtube_oauth_states").delete().eq("state_hash", stateHash);
  const tokenResponse = await fetch(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env("YOUTUBE_CLIENT_ID"),
      client_secret: env("YOUTUBE_CLIENT_SECRET"),
      redirect_uri: REDIRECT_URI,
      grant_type: "authorization_code",
      code_verifier: stateRow.code_verifier,
    }),
  });
  const tokens = await tokenResponse.json();
  if (!tokenResponse.ok || !tokens.access_token) return redirectToApp("error", tokens.error_description || tokens.error || "Google token exchange failed.");
  const channelRows = await fetchOwnedChannels(tokens.access_token);
  if (!channelRows.length) return redirectToApp("error", "No YouTube channels were returned for this selected Google or Brand Account.");
  let refreshToken = tokens.refresh_token as string | undefined;
  if (!refreshToken) {
    const { data: existing } = await admin.from("youtube_connections")
      .select("encrypted_refresh_token")
      .eq("user_id", stateRow.user_id)
      .eq("channel_id", channelRows[0].channel_id)
      .maybeSingle();
    if (existing?.encrypted_refresh_token) refreshToken = await decryptToken(existing.encrypted_refresh_token);
  }
  if (!refreshToken) return redirectToApp("error", "Google did not issue an offline refresh token. Reconnect and approve offline access.");
  const encrypted = await encryptToken(refreshToken);
  // Read the actual Google identity for this OAuth grant. Do not reuse a
  // different Google account's email when the user adds a second account.
  let googleEmail: string | null = null;
  try {
    const identityResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: "Bearer " + tokens.access_token },
    });
    if (identityResponse.ok) {
      const identity = await identityResponse.json();
      googleEmail = typeof identity.email === "string" ? identity.email : null;
    }
  } catch {
    // Channel connection can still be saved if Google omits optional profile data.
  }
  if (!googleEmail) {
    const { data: existingIdentity } = await admin.from("youtube_connections")
      .select("google_email")
      .eq("user_id", stateRow.user_id)
      .eq("channel_id", channelRows[0].channel_id)
      .maybeSingle();
    googleEmail = existingIdentity?.google_email || null;
  }
  const email = googleEmail;
  const grantedScopes = String(tokens.scope || "").split(" ").filter(Boolean);
  const now = new Date().toISOString();
  const connectionRows = channelRows.map((row: any) => ({
    user_id: stateRow.user_id,
    channel_id: row.channel_id,
    google_sub: "youtube-channel:" + row.channel_id,
    google_email: email,
    encrypted_refresh_token: encrypted,
    granted_scopes: grantedScopes,
    connected_at: now,
    updated_at: now,
    last_synced_at: now,
  }));
  const { error: saveConnectionError } = await admin.from("youtube_connections").upsert(connectionRows, { onConflict: "user_id,channel_id" });
  if (saveConnectionError) return redirectToApp("error", "Google connected, but Studio Nexus could not save this channel's secure connection.");
  const channelUpserts = channelRows.map((row: any) => ({ ...row, user_id: stateRow.user_id }));
  const { error: saveChannelsError } = await admin.from("youtube_channels").upsert(channelUpserts, { onConflict: "user_id,channel_id" });
  if (saveChannelsError) return redirectToApp("error", "Google connected, but channel details could not be saved.");
  return redirectToApp("connected", String(channelRows.length) + " channel(s) found");
}
async function startConnection(userId: string) {
  const clientId = env("YOUTUBE_CLIENT_ID");
  if (!clientId || !env("YOUTUBE_CLIENT_SECRET") || !env("YOUTUBE_TOKEN_ENCRYPTION_KEY")) {
    return json({ error: "YouTube setup is incomplete. Add YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET and YOUTUBE_TOKEN_ENCRYPTION_KEY to Supabase Edge Function Secrets first.", redirect_uri: REDIRECT_URI }, 424);
  }
  const state = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const codeVerifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const stateHash = await sha256(state);
  const challenge = await sha256(codeVerifier);
  const admin = adminClient();
  const { error } = await admin.from("youtube_oauth_states").insert({
    state_hash: stateHash, user_id: userId, code_verifier: codeVerifier,
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  });
  if (error) return json({ error: "Could not start a secure Google authorization session." }, 500);
  const authUrl = new URL(GOOGLE_AUTH);
  authUrl.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: ["openid", "email", YOUTUBE_READONLY, ANALYTICS_READONLY].join(" "),
    access_type: "offline",
    prompt: "select_account consent",
    include_granted_scopes: "false",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  return json({ authorization_url: authUrl.toString(), redirect_uri: REDIRECT_URI });
}
async function connectionStatus(userId: string) {
  const admin = adminClient();
  const [{ data: connections, error: connectionError }, { data: channels, error: channelsError }] = await Promise.all([
    admin.from("youtube_connections").select("channel_id,google_email,connected_at,last_synced_at,granted_scopes").eq("user_id", userId).order("connected_at"),
    admin.from("youtube_channels").select("channel_id,channel_title,description,custom_url,thumbnail_url,published_at,subscriber_count,view_count,video_count,last_synced_at,studio_channel_id").eq("user_id", userId).order("channel_title"),
  ]);
  if (connectionError || channelsError) return json({ error: "Could not read YouTube connection status." }, 500);
  const identities = connections || [];
  const emails = identities.map((c: any) => c.google_email).filter(Boolean);
  return json({
    connected: identities.length > 0,
    google_email: emails[0] || null,
    connection_count: identities.length,
    connected_at: identities.reduce((min: string | null, c: any) => !min || c.connected_at < min ? c.connected_at : min, null),
    last_synced_at: identities.reduce((max: string | null, c: any) => !max || c.last_synced_at > max ? c.last_synced_at : max, null),
    channels: channels || [],
  });
}
async function analytics(userId: string, body: any) {
  const channelId = String(body.channel_id || "");
  const startDate = String(body.start_date || "");
  const endDate = String(body.end_date || "");
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(channelId) || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || startDate > endDate) {
    return json({ error: "Provide a valid channel ID and YYYY-MM-DD date range." }, 400);
  }
  const admin = adminClient();
  const [{ data: ownedChannel }, { data: connection }] = await Promise.all([
    admin.from("youtube_channels").select("channel_id,channel_title").eq("user_id", userId).eq("channel_id", channelId).maybeSingle(),
    admin.from("youtube_connections").select("encrypted_refresh_token").eq("user_id", userId).eq("channel_id", channelId).maybeSingle(),
  ]);
  if (!ownedChannel || !connection) return json({ error: "This YouTube channel is not connected to your Studio Nexus account." }, 404);
  const accessToken = await googleRefreshToken(connection.encrypted_refresh_token);
  const query = new URL("https://youtubeanalytics.googleapis.com/v2/reports");
  query.search = new URLSearchParams({
    ids: "channel==" + channelId,
    startDate, endDate,
    metrics: "views,estimatedMinutesWatched,averageViewDuration,likes,comments,shares,subscribersGained,subscribersLost",
    dimensions: "day",
    sort: "day",
  }).toString();
  const response = await fetch(query, { headers: { Authorization: "Bearer " + accessToken } });
  const data = await response.json();
  if (!response.ok) return json({ error: data.error?.message || "YouTube Analytics request failed.", google_status: response.status }, 502);
  return json({ channel_id: channelId, channel_title: ownedChannel.channel_title, start_date: startDate, end_date: endDate, column_headers: data.columnHeaders || [], rows: data.rows || [], fetched_at: new Date().toISOString() });
}

async function syncChannels(userId: string) {
  const admin = adminClient();
  const { data: connections, error: listError } = await admin.from("youtube_connections")
    .select("channel_id,google_email,encrypted_refresh_token,granted_scopes,connected_at")
    .eq("user_id", userId);
  if (listError) return json({ error: "Could not load saved YouTube channel connections." }, 500);
  if (!connections?.length) return json({ error: "Connect a YouTube account first." }, 404);

  const tokenMap = new Map<string, { row: any; encrypted: string }>();
  const failures: string[] = [];
  const uniqueTokens = [...new Set(connections.map((c: any) => c.encrypted_refresh_token))];
  for (const encrypted of uniqueTokens) {
    try {
      const accessToken = await googleRefreshToken(encrypted);
      const rows = await fetchOwnedChannels(accessToken);
      for (const row of rows) tokenMap.set(row.channel_id, { row, encrypted });
    } catch (e) {
      failures.push(e instanceof Error ? e.message : "A saved YouTube channel connection could not be refreshed.");
    }
  }
  if (!tokenMap.size) return json({ error: failures[0] || "No channels were returned for the saved YouTube connections." }, 502);

  const now = new Date().toISOString();
  const { data: existingChannelMappings, error: mappingError } = await admin.from("youtube_channels")
    .select("channel_id,studio_channel_id").eq("user_id", userId);
  if (mappingError) return json({ error: "Could not load saved Studio Nexus channel mappings." }, 500);
  const mappingByChannel = new Map((existingChannelMappings || []).map((item: any) => [item.channel_id, item.studio_channel_id]));
  const channelRows = [...tokenMap.values()].map(({ row, encrypted }) => ({
    row: { ...row, studio_channel_id: mappingByChannel.get(row.channel_id) || null }, encrypted
  }));
  const upserts = channelRows.map(({ row }) => ({ ...row, user_id: userId }));
  const { error: saveChannelsError } = await admin.from("youtube_channels").upsert(upserts, { onConflict: "user_id,channel_id" });
  if (saveChannelsError) return json({ error: "Could not save the latest YouTube channel list." }, 500);

  const connectionUpserts = channelRows.map(({ row, encrypted }) => ({
    user_id: userId,
    channel_id: row.channel_id,
    google_sub: "youtube-channel:" + row.channel_id,
    google_email: connections.find((c: any) => c.channel_id === row.channel_id)?.google_email || connections.find((c: any) => c.google_email)?.google_email || null,
    encrypted_refresh_token: encrypted,
    granted_scopes: connections.find((c: any) => c.channel_id === row.channel_id)?.granted_scopes || connections[0].granted_scopes,
    connected_at: connections.find((c: any) => c.channel_id === row.channel_id)?.connected_at || now,
    updated_at: now,
    last_synced_at: now,
  }));
  const { error: saveConnectionsError } = await admin.from("youtube_connections").upsert(connectionUpserts, { onConflict: "user_id,channel_id" });
  if (saveConnectionsError) return json({ error: "Channels synced, but secure connection records could not be refreshed." }, 500);
  const videoSync = await autoRegisterChannelVideos(userId, channelRows.map(({ row }) => row));
  const statusResponse = await connectionStatus(userId);
  const statusData = await statusResponse.json();
  return json({ ...statusData, video_sync: videoSync });
}
async function autoRegisterChannelVideos(userId: string, channelRows: any[]) {
  const admin = adminClient();
  const summary = {
    channels_checked: 0,
    videos_fetched: 0,
    registered: 0,
    already_linked: 0,
    projects_created: 0,
    reserved_slots_filled: 0,
    needs_review: 0,
    review_items_saved: 0,
    errors: [] as string[],
  };

  const channelCodeRules: Record<string, { prefix: string; name: string }> = {
    "eec4a228-35ba-4aed-8e52-659d81828d1a": { prefix: "KV", name: "KathaVerse Studios" },
    "d89d9db3-4291-4d0d-a9f7-dbfdbf57ce7c": { prefix: "BF", name: "Beyond Frame" },
    "56587a2c-e5d9-4bc7-bb08-6a28235bcde1": { prefix: "CKW", name: "Chinnu Kids World" },
    "178e4607-18e6-479f-a4ce-4abd9b699b99": { prefix: "NS", name: "Nammuru Stories" },
  };

  for (const channel of channelRows) {
    if (!channel.studio_channel_id) continue;
    summary.channels_checked++;

    try {
      const channelRule = channelCodeRules[String(channel.studio_channel_id)];
      if (!channelRule) throw new Error("No project-code rule is configured for the mapped Studio Nexus channel.");
      const codePrefix = channelRule.prefix;
      const studioChannelName = channelRule.name;

      const contentResponse = await channelContent(userId, { channel_id: channel.channel_id });
      const content = await contentResponse.json();
      if (!contentResponse.ok || content.error) throw new Error(content.error || "Could not fetch channel videos.");

      const videos = (content.videos || [])
        .filter((video: any) => video.channel_id === channel.channel_id)
        .sort((a: any, b: any) => {
          const aScheduled = !!a.scheduled_at;
          const bScheduled = !!b.scheduled_at;
          if (aScheduled !== bScheduled) return aScheduled ? -1 : 1;
          const aTime = new Date(a.scheduled_at || a.uploaded_at || a.published_at || 0).getTime();
          const bTime = new Date(b.scheduled_at || b.uploaded_at || b.published_at || 0).getTime();
          return aTime - bTime;
        });

      summary.videos_fetched += videos.length;

      const { data: projects, error: projectError } = await admin.from("projects")
        .select("id,project_code,title,channel_id,metadata,production_status,publishing_status,progress")
        .eq("user_id", userId)
        .eq("channel_id", channel.studio_channel_id);
      if (projectError) throw new Error("Could not load mapped projects: " + projectError.message);

      const projectRows = projects || [];
      const projectIds = projectRows.map((project: any) => project.id);

      const [
        { data: publications, error: publicationError },
        { data: existingLinks, error: linksError },
        { data: reviewRows, error: reviewError },
      ] = await Promise.all([
        projectIds.length
          ? admin.from("project_publications")
              .select("id,project_id,platform,youtube_video_id,status,scheduled_at,published_at,verification_status")
              .eq("user_id", userId).eq("platform", "YouTube").in("project_id", projectIds)
          : Promise.resolve({ data: [], error: null }),
        admin.from("project_youtube_videos")
          .select("id,project_id,youtube_video_id")
          .eq("user_id", userId),
        admin.from("youtube_video_review_queue")
          .select("youtube_video_id,review_status")
          .eq("user_id", userId)
          .in("review_status", ["linked", "dismissed"]),
      ]);

      if (publicationError) throw new Error("Could not load YouTube publishing records: " + publicationError.message);
      if (linksError) throw new Error("Could not load existing YouTube links: " + linksError.message);
      if (reviewError) throw new Error("Could not load existing review decisions: " + reviewError.message);

      const resolvedVideoIds = new Set((reviewRows || []).map((row: any) => row.youtube_video_id));
      const usedProjectIds = new Set<string>();
      for (const publication of publications || []) usedProjectIds.add(publication.project_id);
      for (const link of existingLinks || []) {
        if (link.project_id && projectIds.includes(link.project_id)) usedProjectIds.add(link.project_id);
      }

      const usedCodes = new Set(projectRows.map((project: any) => String(project.project_code || "")));
      const numericCode = new RegExp("^" + codePrefix + "-(\\d+)");
      let nextProjectNumber = projectRows.reduce((max: number, project: any) => {
        const match = String(project.project_code || "").match(numericCode);
        return match ? Math.max(max, Number(match[1])) : max;
      }, 0);

      const isPendingPlaceholder = (project: any) =>
        String(project.title || "").trim().toLowerCase() === "title pending" &&
        !usedProjectIds.has(project.id);

      for (const video of videos) {
        const videoId = String(video.video_id || "");
        if (!videoId) continue;

        const existing = (existingLinks || []).find((link: any) => link.youtube_video_id === videoId);
        if (existing) {
          if (existing.project_id) {
            summary.already_linked++;
            const linkedProject = projectRows.find((item: any) => item.id === existing.project_id);
            if (linkedProject?.project_code) {
              const syncedYouTubeStatus =
                video.state === "Published" ? "Published" :
                video.state === "Scheduled" ? "Scheduled" : "Planned";
              const { error: registrySyncError } = await admin
                .from("youtube_instagram_registry")
                .update({
                  video_duration: video.duration || null,
                  youtube_published_at: video.published_at || null,
                  youtube_scheduled_at: video.scheduled_at || null,
                  youtube_status: syncedYouTubeStatus,
                  updated_at: new Date().toISOString(),
                })
                .eq("user_id", userId)
                .eq("youtube_source", linkedProject.project_code);

              if (registrySyncError) {
                summary.errors.push(
                  (channel.channel_title || channel.channel_id) +
                  ": Could not refresh YT & IG Register details for " +
                  linkedProject.project_code + ": " + registrySyncError.message
                );
              }
            }
          }
          continue;
        }
        if (resolvedVideoIds.has(videoId)) continue;

        const activeProjects = projectRows.filter((project: any) =>
          String(project.title || "").trim().toLowerCase() !== "title pending"
        );
        const ranked = activeProjects.map((project: any) => ({
          project,
          ...scoreYouTubeProjectMatch(video, project),
        })).sort((a: any, b: any) => b.score - a.score);

        const best = ranked[0];
        const second = ranked[1];
        const confidentMatch = best && best.score >= 0.90 &&
          (best.hardMatch === true || !second || best.score - second.score >= 0.12);

        const candidates = ranked.filter((entry: any) => entry.score > 0)
          .slice(0, 5).map((entry: any) => ({
            project_id: entry.project.id,
            project_code: entry.project.project_code,
            title: entry.project.title,
            shared_terms: entry.shared_terms,
            confidence: Number(entry.score.toFixed(2)),
          }));

        const now = new Date().toISOString();
        const videoUrl = video.url || ("https://www.youtube.com/watch?v=" + videoId);
        const videoReference = {
          youtube_video_id: videoId,
          url: videoUrl,
          channel_id: channel.channel_id,
          channel_title: channel.channel_title || studioChannelName,
          thumbnail_url: video.thumbnail_url || null,
          privacy_status: video.privacy_status || null,
          upload_status: video.upload_status || null,
          scheduled_at: video.scheduled_at || null,
          published_at: video.published_at || null,
          duration: video.duration || null,
          view_count: Number(video.view_count || 0),
          like_count: Number(video.like_count || 0),
          comment_count: Number(video.comment_count || 0),
          imported_at: now,
        };

        const mergeYouTubeReference = (metadata: any) => {
          const current = metadata && typeof metadata === "object" ? metadata : {};
          const refs = Array.isArray(current.youtube_video_refs) ? current.youtube_video_refs : [];
          const nextRefs = refs.filter((ref: any) => ref?.youtube_video_id !== videoId);
          nextRefs.push(videoReference);
          const aliases = Array.isArray(current.youtube_match_aliases) ? current.youtube_match_aliases : [];
          const title = String(video.title || "Untitled video");
          return {
            ...current,
            youtube_match_aliases: [...new Set([...aliases, title])],
            youtube_video_refs: nextRefs,
            youtube_imported_from: "YouTube Data API",
            youtube_channel_id: channel.channel_id,
            youtube_channel_title: channel.channel_title || studioChannelName,
            youtube_video_id: videoId,
            youtube_video_url: videoUrl,
            youtube_thumbnail_url: video.thumbnail_url || null,
            youtube_last_imported_at: now,
          };
        };

        let project: any = confidentMatch ? best.project : null;

        if (!project) {
          const reserved = projectRows
            .filter(isPendingPlaceholder)
            .sort((a: any, b: any) => {
              const aMatch = String(a.project_code || "").match(numericCode);
              const bMatch = String(b.project_code || "").match(numericCode);
              return Number(aMatch?.[1] || 0) - Number(bMatch?.[1] || 0);
            })[0];

          if (reserved) {
            const projectMetadata = mergeYouTubeReference({
              ...(reserved.metadata || {}),
              initial_status: "Completed",
              reserved_slot_filled_from_youtube: true,
            });
            const { data: updatedProject, error: updateProjectError } = await admin.from("projects")
              .update({
                title: String(video.title || "Untitled video"),
                production_status: "Completed",
                publishing_status: video.state === "Scheduled" ? "Scheduled" : video.state === "Published" ? "Published" : "Pending",
                progress: 100,
                completed_at: now,
                metadata: projectMetadata,
                notes: "Project details imported from the connected YouTube channel. YouTube reference: " + videoUrl,
                updated_at: now,
              })
              .eq("id", reserved.id).eq("user_id", userId)
              .select("id,project_code,title,channel_id,metadata,production_status,publishing_status,progress")
              .single();

            if (updateProjectError || !updatedProject) {
              throw new Error("Could not fill reserved project " + reserved.project_code + ": " + (updateProjectError?.message || "project not returned"));
            }
            project = updatedProject;
            summary.reserved_slots_filled++;
            usedProjectIds.add(project.id);
            const projectIndex = projectRows.findIndex((row: any) => row.id === project.id);
            if (projectIndex >= 0) projectRows[projectIndex] = project;
          } else {
            let createdProject: any = null;
            let lastCreateError: any = null;

            for (let attempt = 0; attempt < 5 && !createdProject; attempt++) {
              let proposedCode = "";
              do {
                nextProjectNumber++;
                proposedCode = codePrefix + "-" + String(nextProjectNumber).padStart(3, "0");
              } while (usedCodes.has(proposedCode));

              const projectMetadata = mergeYouTubeReference({
                initial_status: "Completed",
                created_from_youtube_sync: true,
              });

              const { data: insertedProject, error: insertProjectError } = await admin.from("projects")
                .insert({
                  user_id: userId,
                  channel_id: channel.studio_channel_id,
                  project_code: proposedCode,
                  title: String(video.title || "Untitled video"),
                  production_status: "Completed",
                  publishing_status: video.state === "Scheduled" ? "Scheduled" : video.state === "Published" ? "Published" : "Pending",
                  progress: 100,
                  completed_at: now,
                  notes: "Project created automatically from a connected YouTube channel upload. YouTube reference: " + videoUrl,
                  metadata: projectMetadata,
                  updated_at: now,
                })
                .select("id,project_code,title,channel_id,metadata,production_status,publishing_status,progress")
                .single();

              if (!insertProjectError && insertedProject) {
                createdProject = insertedProject;
                usedCodes.add(proposedCode);
              } else if (insertProjectError?.code === "23505") {
                usedCodes.add(proposedCode);
                lastCreateError = insertProjectError;
              } else {
                lastCreateError = insertProjectError;
                break;
              }
            }

            if (!createdProject) {
              throw new Error("Could not create the next " + codePrefix + " project: " + (lastCreateError?.message || "insert failed"));
            }
            project = createdProject;
            projectRows.push(project);
            usedProjectIds.add(project.id);
            summary.projects_created++;
          }
        } else {
          const projectMetadata = mergeYouTubeReference(project.metadata);
          const { error: metadataError } = await admin.from("projects")
            .update({ metadata: projectMetadata, updated_at: now })
            .eq("id", project.id).eq("user_id", userId);
          if (metadataError) throw new Error("Could not save the YouTube reference on " + project.project_code + ": " + metadataError.message);
          project.metadata = projectMetadata;
        }

        let publication = (publications || []).find((pub: any) =>
          pub.project_id === project.id &&
          (!pub.youtube_video_id || pub.youtube_video_id === videoId)
        );

        if (!publication) {
          const initialStatus = video.state === "Published" ? "Published" : video.state === "Scheduled" ? "Scheduled" : "Pending";
          const { data: created, error: createError } = await admin.from("project_publications").insert({
            user_id: userId,
            project_id: project.id,
            format: "Video",
            platform: "YouTube",
            status: initialStatus,
            scheduled_at: video.scheduled_at || null,
            published_at: video.published_at || null,
            published_url: video.state === "Published" ? videoUrl : null,
            youtube_video_id: videoId,
            verification_status: "unverified",
            notes: "Created by automatic YouTube channel sync. YouTube reference: " + videoUrl,
          })
          .select("id,project_id,platform,youtube_video_id,status,scheduled_at,published_at,verification_status")
          .single();

          if (createError || !created) throw new Error("Could not create the YouTube publishing record: " + (createError?.message || "record not returned"));
          publication = created;
          publications?.push(created);
          usedProjectIds.add(project.id);
        }

        const linkedResponse = await linkProjectVideo(userId, {
          project_id: project.id,
          channel_id: channel.channel_id,
          video_id: videoId,
          publication_id: publication.id,
        });
        const linked = await linkedResponse.json();

        if (!linkedResponse.ok || linked.error) {
          throw new Error(linked.error || "Could not link the YouTube video to " + project.project_code);
        }

        const { error: reviewUpdateError } = await admin.from("youtube_video_review_queue")
          .update({
            review_status: "linked",
            resolved_project_id: project.id,
            updated_at: now,
          })
          .eq("user_id", userId).eq("youtube_video_id", videoId);

        if (reviewUpdateError) {
          throw new Error("Video was linked, but its review-queue status could not be updated: " + reviewUpdateError.message);
        }

        summary.registered++;
        existingLinks?.push({
          id: linked.video?.id,
          project_id: project.id,
          youtube_video_id: videoId,
        });
        usedProjectIds.add(project.id);
        resolvedVideoIds.add(videoId);
      }
    } catch (error) {
      summary.errors.push((channel.channel_title || channel.channel_id) + ": " +
        (error instanceof Error ? error.message : "Video sync failed."));
    }
  }

  return summary;
}

async function listYouTubeVideoReviewQueue(userId: string) {
  const admin = adminClient();
  const { data, error } = await admin.from("youtube_video_review_queue")
    .select("id,youtube_channel_id,youtube_video_id,video_title,video_url,thumbnail_url,privacy_status,upload_status,scheduled_at,published_at,candidate_projects,review_status,created_at,updated_at")
    .eq("user_id", userId).eq("review_status", "needs_review").order("updated_at", { ascending: false });
  if (error) return json({ error: "Could not load YouTube videos awaiting review." }, 500);
  return json({ items: data || [], count: (data || []).length });
}

async function resolveYouTubeVideoReview(userId: string, body: any) {
  const reviewId = String(body.review_id || "");
  const projectId = String(body.project_id || "");
  const decision = String(body.decision || "link");
  if (!/^[0-9a-f-]{36}$/i.test(reviewId)) return json({ error: "Invalid review item." }, 400);
  const admin = adminClient();
  const { data: item, error: itemError } = await admin.from("youtube_video_review_queue")
    .select("*").eq("id", reviewId).eq("user_id", userId).eq("review_status", "needs_review").maybeSingle();
  if (itemError) return json({ error: "Could not read the selected review item." }, 500);
  if (!item) return json({ error: "This review item is no longer awaiting review." }, 404);

  if (decision === "dismiss") {
    const { error } = await admin.from("youtube_video_review_queue")
      .update({ review_status: "dismissed", updated_at: new Date().toISOString() })
      .eq("id", reviewId).eq("user_id", userId);
    if (error) return json({ error: "Could not dismiss this review item." }, 500);
    return json({ dismissed: true, review_id: reviewId });
  }
  if (decision !== "link" || !/^[0-9a-f-]{36}$/i.test(projectId)) {
    return json({ error: "Choose a project or dismiss this video." }, 400);
  }
  const candidateList = Array.isArray(item.candidate_projects) ? item.candidate_projects : [];
  const isCandidate = candidateList.some((p: any) => p.project_id === projectId);
  const { data: project } = await admin.from("projects").select("id,channel_id")
    .eq("id", projectId).eq("user_id", userId).maybeSingle();
  if (!project) return json({ error: "The selected project was not found." }, 404);
  const { data: mappedChannel } = await admin.from("youtube_channels").select("studio_channel_id")
    .eq("user_id", userId).eq("channel_id", item.youtube_channel_id).maybeSingle();
  if (!mappedChannel || mappedChannel.studio_channel_id !== project.channel_id) {
    return json({ error: "The selected project does not belong to this video's mapped Studio Nexus channel." }, 403);
  }
  const { data: existingPublication, error: pubError } = await admin.from("project_publications")
    .select("id").eq("user_id", userId).eq("project_id", projectId).eq("platform", "YouTube")
    .or("youtube_video_id.is.null,youtube_video_id.eq." + item.youtube_video_id).limit(1).maybeSingle();
  if (pubError) return json({ error: "Could not load the project's YouTube publishing slot." }, 500);
  let publicationId = existingPublication?.id || null;
  if (!publicationId) {
    const { data: created, error: createError } = await admin.from("project_publications").insert({
      user_id: userId, project_id: projectId, format: "Video", platform: "YouTube",
      status: "Pending", verification_status: "unverified",
      notes: "Created after manual confirmation in the YouTube video review queue."
    }).select("id").single();
    if (createError || !created) return json({ error: "Could not create a YouTube publishing slot for this project." }, 500);
    publicationId = created.id;
  }
  const linkResponse = await linkProjectVideo(userId, {
    project_id: projectId, channel_id: item.youtube_channel_id,
    video_id: item.youtube_video_id, publication_id: publicationId
  });
  const linked = await linkResponse.json();
  if (!linkResponse.ok || linked.error) return json({ error: linked.error || "Could not verify and link this YouTube video." }, linkResponse.status || 502);
  const { error: updateError } = await admin.from("youtube_video_review_queue")
    .update({ review_status: "linked", resolved_project_id: projectId, updated_at: new Date().toISOString() })
    .eq("id", reviewId).eq("user_id", userId);
  if (updateError) return json({ error: "Video was linked, but the review item could not be updated. Refresh and check project videos." }, 500);
  return json({ linked: true, project_id: projectId, video: linked.video, was_suggested_candidate: isCandidate });
}

function normalizeYouTubeMatchTitle(value: string) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}
function scoreYouTubeProjectMatch(video: any, project: any) {
  const title = normalizeYouTubeMatchTitle(video.title);
  const description = normalizeYouTubeMatchTitle(video.description);
  const searchable = " " + title + " " + description + " ";
  const projectTitle = normalizeYouTubeMatchTitle(project.title);
  const code = normalizeYouTubeMatchTitle(project.project_code);
  const aliases = Array.isArray(project.metadata?.youtube_match_aliases)
    ? project.metadata.youtube_match_aliases.map((value: any) => normalizeYouTubeMatchTitle(String(value)))
    : [];
  const titleTokens = new Set(title.split(" ").filter((token: string) => token.length > 2));
  const projectTokens = projectTitle.split(" ").filter((token: string) => token.length > 2);
  const sharedTerms = projectTokens.filter((token: string) => titleTokens.has(token)).length;
  const coverage = projectTokens.length ? sharedTerms / projectTokens.length : 0;
  if (code && searchable.includes(" " + code + " ")) return { score: 1, hardMatch: true, shared_terms: sharedTerms };
  if (projectTitle && (title === projectTitle || aliases.includes(title))) return { score: 1, hardMatch: true, shared_terms: sharedTerms };
  if (aliases.some((alias: string) => alias.length >= 12 && title.includes(alias))) return { score: 0.97, hardMatch: true, shared_terms: sharedTerms };
  if (projectTitle.length >= 12 && title.includes(projectTitle)) return { score: 0.95, hardMatch: true, shared_terms: sharedTerms };
  return { score: coverage, hardMatch: false, shared_terms: sharedTerms };
}

async function mapChannel(userId: string, body: any, req: Request) {
  const channelId = String(body.channel_id || "");
  const studioId = body.studio_channel_id ? String(body.studio_channel_id) : null;
  const admin = adminClient();
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(channelId)) return json({ error: "Invalid YouTube channel ID." }, 400);
  if (studioId) {
    // Verify ownership with the signed-in user's RLS session. The browser can
    // read this user's channels, while the server secret key may not have
    // direct SELECT grants on the legacy channels table.
    const publishableKey = getPublishableKey();
    const authorization = req.headers.get("Authorization") || "";
    if (!publishableKey || !authorization.startsWith("Bearer ")) {
      return json({ error: "Your Studio Nexus session could not verify channel ownership. Sign in again." }, 401);
    }
    const userClient = createClient(SUPABASE_URL, publishableKey, {
      global: { headers: { Authorization: authorization } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: studioChannel, error: studioError } = await userClient.from("channels")
      .select("id").eq("id", studioId).eq("user_id", userId).maybeSingle();
    if (studioError) return json({ error: "Could not verify the selected Studio Nexus channel: " + studioError.message }, 500);
    if (!studioChannel) return json({ error: "The selected Studio Nexus channel was not found in your account." }, 403);
  }
  const { data, error } = await admin.from("youtube_channels").update({ studio_channel_id: studioId, updated_at: new Date().toISOString() })
    .eq("user_id", userId).eq("channel_id", channelId).select("channel_id,channel_title,studio_channel_id").maybeSingle();
  if (error || !data) return json({ error: error?.message || "Could not save the channel mapping." }, 500);
  return json({ mapped: true, channel: data });
}


async function channelContent(userId: string, body: any) {
  const channelId = String(body.channel_id || "");
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(channelId)) return json({ error: "Provide a valid YouTube channel ID." }, 400);
  const admin = adminClient();
  const [{ data: ownedChannel }, { data: connection }] = await Promise.all([
    admin.from("youtube_channels").select("channel_id,channel_title").eq("user_id", userId).eq("channel_id", channelId).maybeSingle(),
    admin.from("youtube_connections").select("encrypted_refresh_token").eq("user_id", userId).eq("channel_id", channelId).maybeSingle(),
  ]);
  if (!ownedChannel || !connection) return json({ error: "This YouTube channel has no saved connection. Reconnect that Brand Account." }, 404);
  const accessToken = await googleRefreshToken(connection.encrypted_refresh_token);
  const api = async (path: string, params: Record<string, string>) => {
    const url = new URL("https://www.googleapis.com/youtube/v3/" + path);
    url.search = new URLSearchParams(params).toString();
    const response = await fetch(url, { headers: { Authorization: "Bearer " + accessToken } });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || "YouTube Data API request failed (" + response.status + ").");
    return data;
  };

  const channelData = await api("channels", { part: "contentDetails", id: channelId });
  const uploadsPlaylistId = channelData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploadsPlaylistId) throw new Error("YouTube did not return the channel's uploads playlist.");

  const playlistItems: any[] = [];
  let pageToken = "";
  let uploadPages = 0;
  do {
    const params: Record<string,string> = { part: "snippet,contentDetails,status", playlistId: uploadsPlaylistId, maxResults: "50" };
    if (pageToken) params.pageToken = pageToken;
    const page = await api("playlistItems", params);
    playlistItems.push(...(page.items || []));
    pageToken = page.nextPageToken || "";
    uploadPages++;
  } while (pageToken && uploadPages < 50);
  const hasMoreUploads = !!pageToken;

  // The uploads playlist does not reliably surface every private scheduled video.
  // Search the authenticated channel's private uploads as well, then resolve status.publishAt.
  const privateVideoIds: string[] = [];
  let hasMorePrivateVideos = false;
  try {
    const privatePage = await api("search", {
      part: "id",
      forMine: "true",
      type: "video",
      maxResults: "50",
      order: "date",
    });
    for (const item of privatePage.items || []) {
      const id = item.id?.videoId;
      if (id) privateVideoIds.push(id);
    }
    hasMorePrivateVideos = !!privatePage.nextPageToken;
  } catch {
    // Keep ordinary uploads and playlists available even if private-video search is unavailable.
  }

  const videoIds = [...new Set([
    ...playlistItems.map((item: any) => item.contentDetails?.videoId).filter(Boolean),
    ...privateVideoIds,
  ])];
  const videos: any[] = [];
  for (let i = 0; i < videoIds.length; i += 50) {
    const batch = videoIds.slice(i, i + 50);
    if (!batch.length) continue;
    const data = await api("videos", {
      part: "snippet,status,contentDetails,statistics",
      id: batch.join(","),
      maxResults: "50",
    });
    videos.push(...(data.items || []));
  }

  const now = Date.now();
  const normalizedVideos = videos.map((video: any) => {
    const privacy = video.status?.privacyStatus || "unknown";
    const publishAt = video.status?.publishAt || null;
    const scheduled = privacy === "private" && !!publishAt;
    const uploadStatus = video.status?.uploadStatus || "unknown";
    let state = "Private / unpublished";
    if (scheduled) state = "Scheduled";
    else if (privacy === "public") state = "Published";
    else if (privacy === "unlisted") state = "Unlisted";
    else if (uploadStatus !== "processed") state = uploadStatus.charAt(0).toUpperCase() + uploadStatus.slice(1);
    const uploadedAt = video.snippet?.publishedAt || null;
    return {
      video_id: video.id,
      title: video.snippet?.title || "Untitled video",
      description: video.snippet?.description || "",
      channel_id: video.snippet?.channelId || null,
      thumbnail_url: video.snippet?.thumbnails?.medium?.url || video.snippet?.thumbnails?.default?.url || null,
      privacy_status: privacy,
      upload_status: uploadStatus,
      state,
      published_at: privacy === "public" ? uploadedAt : null,
      uploaded_at: uploadedAt,
      scheduled_at: scheduled ? publishAt : null,
      duration: video.contentDetails?.duration || null,
      view_count: Number(video.statistics?.viewCount || 0),
      like_count: Number(video.statistics?.likeCount || 0),
      comment_count: Number(video.statistics?.commentCount || 0),
      url: "https://www.youtube.com/watch?v=" + video.id,
    };
  }).sort((a: any, b: any) => new Date(b.published_at || b.uploaded_at || 0).getTime() - new Date(a.published_at || a.uploaded_at || 0).getTime());

  const scheduled = normalizedVideos
    .filter((v: any) => v.state === "Scheduled")
    .sort((a: any, b: any) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());

  const playlists: any[] = [];
  let playlistPageToken = "";
  let playlistPages = 0;
  do {
    const params: Record<string,string> = { part: "snippet,contentDetails,status", mine: "true", maxResults: "50" };
    if (playlistPageToken) params.pageToken = playlistPageToken;
    const page = await api("playlists", params);
    playlists.push(...(page.items || []).map((item: any) => ({
      playlist_id: item.id,
      title: item.snippet?.title || "Untitled playlist",
      description: item.snippet?.description || "",
      thumbnail_url: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || null,
      video_count: Number(item.contentDetails?.itemCount || 0),
      privacy_status: item.status?.privacyStatus || "unknown",
      published_at: item.snippet?.publishedAt || null,
      url: "https://www.youtube.com/playlist?list=" + item.id,
    })));
    playlistPageToken = page.nextPageToken || "";
    playlistPages++;
  } while (playlistPageToken && playlistPages < 10);
  const hasMorePlaylists = !!playlistPageToken;
  playlists.sort((a: any, b: any) => a.title.localeCompare(b.title));

  const publishedCount = normalizedVideos.filter((v: any) => v.state === "Published").length;
  const scheduledCount = normalizedVideos.filter((v: any) => v.state === "Scheduled").length;
  const privateCount = normalizedVideos.filter((v: any) => v.state === "Private / unpublished").length;
  const unlistedCount = normalizedVideos.filter((v: any) => v.state === "Unlisted").length;
  const processingCount = normalizedVideos.filter((v: any) => ["Uploaded","Failed","Rejected","Deleted"].includes(v.state)).length;

  return json({
    channel_id: channelId,
    channel_title: ownedChannel.channel_title,
    fetched_at: new Date().toISOString(),
    upload_playlist_id: uploadsPlaylistId,
    counts: {
      total_uploaded: normalizedVideos.length,
      published: publishedCount,
      scheduled: scheduledCount,
      private_unpublished: privateCount,
      unlisted: unlistedCount,
      processing_or_failed: processingCount,
    },
    videos: normalizedVideos,
    scheduled_videos: scheduled,
    playlists,
    has_more_uploads: hasMoreUploads,
    has_more_private_videos: hasMorePrivateVideos,
    has_more_playlists: hasMorePlaylists,
  });
}


async function listProjectVideos(userId: string, body: any) {
  const projectId = String(body.project_id || "");
  const admin = adminClient();
  const { data: project, error: projectError } = await admin.from("projects")
    .select("id,channel_id,project_code,title")
    .eq("id", projectId).eq("user_id", userId).maybeSingle();
  if (projectError) return json({ error: "Could not read this project." }, 500);
  if (!project) return json({ error: "Project not found in this Studio Nexus account." }, 404);
  const { data: videos, error } = await admin.from("project_youtube_videos")
    .select("id,youtube_channel_id,youtube_video_id,title,video_url,privacy_status,published_at,scheduled_at,publication_id,upload_status,last_synced_at,created_at")
    .eq("user_id", userId).eq("project_id", projectId).order("created_at");
  if (error) return json({ error: "Could not read the YouTube videos linked to this project." }, 500);
  return json({ project_id: projectId, videos: videos || [] });
}

async function linkProjectVideo(userId: string, body: any) {
  const projectId = String(body.project_id || "");
  const youtubeChannelId = String(body.channel_id || "");
  const videoId = String(body.video_id || "");
  const publicationId = body.publication_id ? String(body.publication_id) : null;
  if (!/^[0-9a-f-]{36}$/i.test(projectId) || !/^[A-Za-z0-9_-]{10,40}$/.test(youtubeChannelId) || !/^[A-Za-z0-9_-]{6,20}$/.test(videoId)) {
    return json({ error: "Provide a valid project, YouTube channel and video ID." }, 400);
  }
  if (publicationId && !/^[0-9a-f-]{36}$/i.test(publicationId)) return json({ error: "Invalid publication slot." }, 400);
  const admin = adminClient();
  const [{ data: project, error: projectError }, { data: studioChannel, error: channelError }] = await Promise.all([
    admin.from("projects").select("id,channel_id,project_code,title,publishing_status").eq("id", projectId).eq("user_id", userId).maybeSingle(),
    admin.from("youtube_channels").select("channel_id,channel_title,studio_channel_id").eq("user_id", userId).eq("channel_id", youtubeChannelId).maybeSingle(),
  ]);
  if (projectError || channelError) return json({ error: "Could not verify the project and YouTube channel." }, 500);
  if (!project) return json({ error: "Project not found in this Studio Nexus account." }, 404);
  if (!studioChannel || studioChannel.studio_channel_id !== project.channel_id) {
    return json({ error: "This YouTube channel is not mapped to the project's Studio Nexus channel. Map it in YouTube Connections first." }, 403);
  }

  let publication: any = null;
  if (publicationId) {
    const { data, error } = await admin.from("project_publications")
      .select("id,project_id,user_id,format,platform,status,scheduled_at,published_at,verification_status")
      .eq("id", publicationId).eq("project_id", projectId).eq("user_id", userId).maybeSingle();
    if (error) return json({ error: "Could not verify the selected publishing slot." }, 500);
    if (!data) return json({ error: "The selected publishing slot does not belong to this project." }, 403);
    if (String(data.platform || "").toLowerCase() !== "youtube") {
      return json({ error: "Choose a YouTube publishing slot for this YouTube video." }, 400);
    }
    publication = data;
  }

  const { data: connection, error: connectionError } = await admin.from("youtube_connections")
    .select("encrypted_refresh_token").eq("user_id", userId).eq("channel_id", youtubeChannelId).maybeSingle();
  if (connectionError || !connection) return json({ error: "No saved Google connection exists for this YouTube channel. Reconnect it first." }, 404);
  const accessToken = await googleRefreshToken(connection.encrypted_refresh_token);
  const videoUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  videoUrl.search = new URLSearchParams({ part: "snippet,status", id: videoId }).toString();
  const response = await fetch(videoUrl, { headers: { Authorization: "Bearer " + accessToken } });
  const data = await response.json();
  if (!response.ok) return json({ error: data.error?.message || "Could not verify the selected YouTube video." }, 502);
  const video = data.items?.[0];
  if (!video || video.snippet?.channelId !== youtubeChannelId) {
    return json({ error: "The selected video does not belong to the YouTube channel mapped to this project." }, 403);
  }

  const privacyStatus = video.status?.privacyStatus || "unknown";
  const scheduledAt = privacyStatus === "private" ? (video.status?.publishAt || null) : null;
  const actualPublishedAt = privacyStatus === "public" ? (video.snippet?.publishedAt || null) : null;
  const state = privacyStatus === "public" ? "Published" : scheduledAt ? "Scheduled" : "Pending";

  const { data: existingLink, error: existingError } = await admin.from("project_youtube_videos")
    .select("id,project_id,publication_id,scheduled_at,published_at")
    .eq("user_id", userId).eq("youtube_video_id", videoId).maybeSingle();
  if (existingError) return json({ error: "Could not check whether this YouTube video is already linked." }, 500);
  if (existingLink && existingLink.project_id !== projectId) {
    return json({ error: "This YouTube video is already linked to another project." }, 409);
  }
  if (existingLink?.publication_id && publicationId && existingLink.publication_id !== publicationId) {
    return json({ error: "This YouTube video is already linked to a different publishing slot. Remove the link first if you need to move it." }, 409);
  }

  const row = {
    user_id: userId,
    project_id: projectId,
    youtube_channel_id: youtubeChannelId,
    youtube_video_id: videoId,
    title: video.snippet?.title || "Untitled video",
    video_url: "https://www.youtube.com/watch?v=" + videoId,
    privacy_status: privacyStatus,
    upload_status: video.status?.uploadStatus || null,
    published_at: actualPublishedAt || existingLink?.published_at || null,
    scheduled_at: scheduledAt || (privacyStatus === "public" ? (existingLink?.scheduled_at || publication?.scheduled_at || null) : null),
    publication_id: publicationId || existingLink?.publication_id || null,
    last_synced_at: new Date().toISOString(),
    sync_error: null,
  };

  let saved: any = null;
  let saveError: any = null;
  if (existingLink) {
    const result = await admin.from("project_youtube_videos").update(row)
      .eq("id", existingLink.id)
      .select("id,youtube_channel_id,youtube_video_id,title,video_url,privacy_status,published_at,scheduled_at,publication_id,upload_status,last_synced_at,created_at")
      .single();
    saved = result.data; saveError = result.error;
  } else {
    const result = await admin.from("project_youtube_videos").insert(row)
      .select("id,youtube_channel_id,youtube_video_id,title,video_url,privacy_status,published_at,scheduled_at,publication_id,upload_status,last_synced_at,created_at")
      .single();
    saved = result.data; saveError = result.error;
  }
  if (saveError) return json({ error: saveError.code === "23505" ? "This YouTube video or publishing slot is already linked." : "Could not save the video-to-project link." }, 500);

  if (publicationId) {
    const publicationUpdate: any = {
      youtube_video_id: videoId,
      status: state,
      last_youtube_sync_at: new Date().toISOString(),
      last_platform_sync_at: new Date().toISOString(),
      verification_status: "verified",
      sync_error: null,
    };
    if (state === "Scheduled") publicationUpdate.scheduled_at = scheduledAt;
    if (state === "Published") {
      publicationUpdate.published_url = row.video_url;
      publicationUpdate.published_at = actualPublishedAt;
      if (!publicationUpdate.scheduled_at) publicationUpdate.scheduled_at = publication?.scheduled_at || null;
    }
    if (state === "Pending") publicationUpdate.scheduled_at = null;
    const { error: publicationUpdateError } = await admin.from("project_publications")
      .update(publicationUpdate).eq("id", publicationId).eq("project_id", projectId).eq("user_id", userId);
    if (publicationUpdateError) return json({ error: "Video linked, but the publishing slot could not be updated. Refresh and try again." }, 500);
    if (publication.status !== state || publication.verification_status !== "verified") {
      await admin.from("publication_history").insert({
        user_id: userId, project_id: projectId, source_table: "project_publications",
        source_record_id: publicationId, platform: "YouTube", event_type: "platform_verified",
        previous_status: publication.status || null, new_status: state,
        scheduled_at: state === "Scheduled" ? scheduledAt : (publication.scheduled_at || null),
        published_at: actualPublishedAt || publication.published_at || null,
        external_post_id: videoId, external_url: row.video_url,
        details: { source: "youtube_data_api", privacy_status: privacyStatus, publish_at: scheduledAt },
      });
    }
    await updateProjectPublishingRollup(admin, userId, projectId);
  }

  return json({ linked: true, already_linked: !!existingLink, video: saved });
}

async function updateProjectPublishingRollup(admin: any, userId: string, projectId: string) {
  const [{ data: pubs }, { data: project }] = await Promise.all([
    admin.from("project_publications").select("status,platform").eq("user_id", userId).eq("project_id", projectId),
    admin.from("projects").select("publishing_status").eq("user_id", userId).eq("id", projectId).maybeSingle(),
  ]);
  const ytPubs = (pubs || []).filter((p: any) => String(p.platform || "").toLowerCase() === "youtube");
  if (!ytPubs.length || !project) return;
  let nextStatus: string | null = null;
  if (ytPubs.every((p: any) => p.status === "Published")) nextStatus = "Published";
  else if (ytPubs.some((p: any) => p.status === "Scheduled")) nextStatus = "Scheduled";
  else if (project.publishing_status === "Scheduled") nextStatus = "Pending";
  if (nextStatus && nextStatus !== project.publishing_status) {
    await admin.from("projects").update({ publishing_status: nextStatus, updated_at: new Date().toISOString() })
      .eq("id", projectId).eq("user_id", userId);
  }
}

async function unlinkProjectVideo(userId: string, body: any) {
  const projectId = String(body.project_id || "");
  const linkId = String(body.link_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(projectId) || !/^[0-9a-f-]{36}$/i.test(linkId)) return json({ error: "Invalid project or video link." }, 400);
  const admin = adminClient();
  const { data, error } = await admin.from("project_youtube_videos").delete()
    .eq("id", linkId).eq("project_id", projectId).eq("user_id", userId)
    .select("id").maybeSingle();
  if (error) return json({ error: "Could not remove the YouTube video link." }, 500);
  if (!data) return json({ error: "The video link was not found." }, 404);
  return json({ removed: true });
}

async function projectAnalytics(userId: string, body: any) {
  const projectId = String(body.project_id || "");
  const startDate = String(body.start_date || "");
  const endDate = String(body.end_date || "");
  if (!/^[0-9a-f-]{36}$/i.test(projectId) || !/^\\d{4}-\\d{2}-\\d{2}$/.test(startDate) || !/^\\d{4}-\\d{2}-\\d{2}$/.test(endDate) || startDate > endDate) {
    return json({ error: "Provide a valid project and YYYY-MM-DD date range." }, 400);
  }
  const admin = adminClient();
  const { data: project, error: projectError } = await admin.from("projects")
    .select("id,project_code,title,channel_id")
    .eq("id", projectId).eq("user_id", userId).maybeSingle();
  if (projectError) return json({ error: "Could not read this project." }, 500);
  if (!project) return json({ error: "Project not found in this Studio Nexus account." }, 404);
  const [{ data: linkedChannel }, { data: linkedVideos, error: videoError }] = await Promise.all([
    admin.from("youtube_channels").select("channel_id,channel_title")
      .eq("user_id", userId).eq("studio_channel_id", project.channel_id).maybeSingle(),
    admin.from("project_youtube_videos").select("youtube_channel_id,youtube_video_id,title,video_url,privacy_status,published_at,scheduled_at")
      .eq("user_id", userId).eq("project_id", projectId).order("created_at"),
  ]);
  if (videoError) return json({ error: "Could not read linked project videos." }, 500);
  const videos = linkedVideos || [];
  if (!videos.length) return json({ project_id: projectId, project_code: project.project_code, project_title: project.title, rows: [], column_headers: [], linked_videos: [], no_videos_linked: true, start_date: startDate, end_date: endDate });
  if (!linkedChannel || videos.some((v: any) => v.youtube_channel_id !== linkedChannel.channel_id)) {
    return json({ error: "The project's linked YouTube channel is missing or no longer mapped correctly." }, 409);
  }
  const { data: connection, error: connectionError } = await admin.from("youtube_connections")
    .select("encrypted_refresh_token")
    .eq("user_id", userId).eq("channel_id", linkedChannel.channel_id).maybeSingle();
  if (connectionError || !connection) return json({ error: "No saved Google connection exists for this project's YouTube channel." }, 404);
  const accessToken = await googleRefreshToken(connection.encrypted_refresh_token);
  const query = new URL("https://youtubeanalytics.googleapis.com/v2/reports");
  query.search = new URLSearchParams({
    ids: "channel==" + linkedChannel.channel_id,
    startDate, endDate,
    metrics: "views,estimatedMinutesWatched,averageViewDuration,likes,comments,shares,subscribersGained,subscribersLost",
    dimensions: "day",
    sort: "day",
    filters: "video==" + videos.map((v: any) => v.youtube_video_id).join(","),
  }).toString();
  const response = await fetch(query, { headers: { Authorization: "Bearer " + accessToken } });
  const data = await response.json();
  if (!response.ok) return json({ error: data.error?.message || "YouTube project analytics request failed.", google_status: response.status }, 502);
  return json({
    project_id: projectId,
    project_code: project.project_code,
    project_title: project.title,
    channel_id: linkedChannel.channel_id,
    channel_title: linkedChannel.channel_title,
    start_date: startDate,
    end_date: endDate,
    linked_videos: videos,
    column_headers: data.columnHeaders || [],
    rows: data.rows || [],
    fetched_at: new Date().toISOString(),
  });
}


async function syncAllConnectedChannelUploads() {
  const admin = adminClient();
  const { data: rows, error } = await admin.from("youtube_connections").select("user_id");
  if (error) return json({ error: "Could not load connected YouTube accounts for automatic upload sync." }, 500);
  const userIds = [...new Set((rows || []).map((row: any) => row.user_id).filter(Boolean))] as string[];
  const summary = { users_checked: 0, channels_checked: 0, videos_fetched: 0, registered: 0, already_linked: 0, needs_review: 0, review_items_saved: 0, errors: [] as string[] };
  for (const userId of userIds) {
    try {
      const response = await syncChannels(userId);
      const data = await response.json();
      if (!response.ok || data.error) {
        summary.errors.push("A connected account could not sync: " + (data.error || "YouTube sync failed."));
        continue;
      }
      summary.users_checked++;
      const videoSync = data.video_sync || {};
      summary.channels_checked += Number(videoSync.channels_checked || 0);
      summary.videos_fetched += Number(videoSync.videos_fetched || 0);
      summary.registered += Number(videoSync.registered || 0);
      summary.already_linked += Number(videoSync.already_linked || 0);
      summary.needs_review += Number(videoSync.needs_review || 0);
      summary.review_items_saved += Number(videoSync.review_items_saved || 0);
      if (Array.isArray(videoSync.errors)) summary.errors.push(...videoSync.errors);
    } catch (e) {
      summary.errors.push(e instanceof Error ? e.message : "Automatic YouTube upload sync failed.");
    }
  }
  return json({ ...summary, checked_at: new Date().toISOString() });
}

async function syncPublishingStatus(userId?: string) {
  const admin = adminClient();
  let linksQuery: any = admin.from("project_youtube_videos")
    .select("id,user_id,project_id,publication_id,youtube_channel_id,youtube_video_id,privacy_status,upload_status,scheduled_at,published_at")
    .order("created_at");
  if (userId) linksQuery = linksQuery.eq("user_id", userId);
  const { data: links, error: linksError } = await linksQuery;
  if (linksError) return json({ error: "Could not load linked project videos for YouTube status sync." }, 500);
  if (!links?.length) return json({ synced: 0, published: 0, scheduled: 0, message: "No project videos are linked yet." });

  const groups = new Map<string, any[]>();
  for (const link of links) {
    const key = link.user_id + ":" + link.youtube_channel_id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(link);
  }

  let synced = 0, published = 0, scheduled = 0, failed = 0;
  const affectedProjects = new Set<string>();

  for (const groupLinks of groups.values()) {
    const first = groupLinks[0];
    const { data: connection, error: connectionError } = await admin.from("youtube_connections")
      .select("encrypted_refresh_token")
      .eq("user_id", first.user_id).eq("channel_id", first.youtube_channel_id).maybeSingle();
    if (connectionError || !connection) {
      failed += groupLinks.length;
      for (const link of groupLinks) {
        await admin.from("project_youtube_videos").update({ sync_error: "YouTube channel connection is missing.", last_synced_at: new Date().toISOString() }).eq("id", link.id);
      }
      continue;
    }

    let accessToken = "";
    try {
      accessToken = await googleRefreshToken(connection.encrypted_refresh_token);
    } catch (e) {
      failed += groupLinks.length;
      const message = e instanceof Error ? e.message : "Could not refresh the YouTube connection.";
      for (const link of groupLinks) {
        await admin.from("project_youtube_videos").update({ sync_error: message.slice(0, 250), last_synced_at: new Date().toISOString() }).eq("id", link.id);
      }
      continue;
    }

    const byVideoId = new Map<string, any[]>();
    for (const link of groupLinks) {
      if (!byVideoId.has(link.youtube_video_id)) byVideoId.set(link.youtube_video_id, []);
      byVideoId.get(link.youtube_video_id)!.push(link);
    }
    const videoIds = [...byVideoId.keys()];
    for (let offset = 0; offset < videoIds.length; offset += 50) {
      const batch = videoIds.slice(offset, offset + 50);
      try {
        const apiUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
        apiUrl.search = new URLSearchParams({ part: "snippet,status", id: batch.join(",") }).toString();
        const response = await fetch(apiUrl, { headers: { Authorization: "Bearer " + accessToken } });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error?.message || "YouTube video status request failed.");
        const returned = new Map<string, any>((data.items || []).map((v: any) => [v.id, v]));

        for (const videoId of batch) {
          const video = returned.get(videoId);
          const matchingLinks = byVideoId.get(videoId) || [];
          if (!video) {
            failed += matchingLinks.length;
            for (const link of matchingLinks) {
              await admin.from("project_youtube_videos").update({ sync_error: "Video was not returned by YouTube. Check that it still exists and is accessible.", last_synced_at: new Date().toISOString() }).eq("id", link.id);
            }
            continue;
          }

          const privacy = video.status?.privacyStatus || "unknown";
          const publishAt = privacy === "private" ? (video.status?.publishAt || null) : null;
          const isPublished = privacy === "public";
          const actualPublishedAt = isPublished ? (video.snippet?.publishedAt || null) : null;
          const now = new Date().toISOString();

          for (const link of matchingLinks) {
            const nextScheduledAt = publishAt || (isPublished ? link.scheduled_at : null);
            const nextPublishedAt = actualPublishedAt || link.published_at || null;
            const { error: videoUpdateError } = await admin.from("project_youtube_videos").update({
              title: video.snippet?.title || link.title,
              video_url: "https://www.youtube.com/watch?v=" + videoId,
              privacy_status: privacy,
              upload_status: video.status?.uploadStatus || null,
              scheduled_at: nextScheduledAt,
              published_at: nextPublishedAt,
              last_synced_at: now,
              sync_error: null,
            }).eq("id", link.id);
            if (videoUpdateError) { failed++; continue; }
            synced++;
            affectedProjects.add(link.project_id);
            if (isPublished) published++;
            else if (publishAt) scheduled++;

            if (link.publication_id) {
              const { data: oldPublication } = await admin.from("project_publications")
                .select("id,status,scheduled_at,published_at,published_url,verification_status")
                .eq("id", link.publication_id).eq("project_id", link.project_id).eq("user_id", link.user_id).maybeSingle();

              if (oldPublication) {
                const publicationUpdate: any = {
                  youtube_video_id: videoId, last_youtube_sync_at: now,
                  last_platform_sync_at: now, verification_status: "verified", sync_error: null,
                };
                if (isPublished) {
                  publicationUpdate.status = "Published";
                  publicationUpdate.published_url = "https://www.youtube.com/watch?v=" + videoId;
                  publicationUpdate.published_at = actualPublishedAt || oldPublication.published_at || now;
                  // Keep the original schedule time as history after YouTube clears status.publishAt.
                  publicationUpdate.scheduled_at = oldPublication.scheduled_at || link.scheduled_at || null;
                } else if (publishAt) {
                  publicationUpdate.status = "Scheduled";
                  publicationUpdate.scheduled_at = publishAt;
                } else if (oldPublication.status === "Scheduled") {
                  // A private video with no publishAt is no longer scheduled.
                  publicationUpdate.status = "Pending";
                  publicationUpdate.scheduled_at = null;
                }
                const { error: pubUpdateError } = await admin.from("project_publications").update(publicationUpdate)
                  .eq("id", oldPublication.id).eq("user_id", link.user_id);
                if (pubUpdateError) failed++;
                else {
                  const nextStatus = publicationUpdate.status || oldPublication.status;
                  if (oldPublication.status !== nextStatus || oldPublication.verification_status !== "verified") {
                    await admin.from("publication_history").insert({
                      user_id: link.user_id, project_id: link.project_id,
                      source_table: "project_publications", source_record_id: oldPublication.id,
                      platform: "YouTube", event_type: "platform_verified",
                      previous_status: oldPublication.status || null, new_status: nextStatus || null,
                      scheduled_at: publicationUpdate.scheduled_at ?? oldPublication.scheduled_at ?? null,
                      published_at: publicationUpdate.published_at ?? oldPublication.published_at ?? null,
                      external_post_id: videoId, external_url: "https://www.youtube.com/watch?v=" + videoId,
                      details: { source: "youtube_data_api", privacy_status: privacy, publish_at: publishAt },
                    });
                  }
                }
              }
            }
          }
        }
      } catch (e) {
        failed += batch.length;
        const message = e instanceof Error ? e.message : "YouTube status sync failed.";
        for (const videoId of batch) {
          for (const link of byVideoId.get(videoId) || []) {
            await admin.from("project_youtube_videos").update({ sync_error: message.slice(0, 250), last_synced_at: new Date().toISOString() }).eq("id", link.id);
          }
        }
      }
    }
  }

  for (const projectId of affectedProjects) {
    const ownerLink = links.find((link: any) => link.project_id === projectId);
    if (ownerLink) await updateProjectPublishingRollup(admin, ownerLink.user_id, projectId);
  }

  return json({ synced, published, scheduled, failed, checked_at: new Date().toISOString() });
}

async function disconnect(userId: string) {
  const admin = adminClient();
  const { data: connections } = await admin.from("youtube_connections").select("encrypted_refresh_token").eq("user_id", userId);
  const tokens = [...new Set((connections || []).map((c: any) => c.encrypted_refresh_token))];
  await Promise.all(tokens.map(async (encrypted: string) => {
    try {
      const token = await decryptToken(encrypted);
      await fetch("https://oauth2.googleapis.com/revoke", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token }),
      });
    } catch { /* Continue removing local data if Google's revoke endpoint is unavailable. */ }
  }));
  await Promise.all([
    admin.from("youtube_channels").delete().eq("user_id", userId),
    admin.from("youtube_connections").delete().eq("user_id", userId),
    admin.from("youtube_oauth_states").delete().eq("user_id", userId),
  ]);
  return json({ disconnected: true });
}
async function handleRequest(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method === "GET") {
    const url = new URL(req.url);
    if (url.searchParams.has("code") || url.searchParams.has("error")) {
      try { return await handleCallback(req); }
      catch (e) { return redirectToApp("error", e instanceof Error ? e.message : "Google authorization failed."); }
    }
    return json({ error: "Use the authenticated POST action endpoint." }, 405);
  }
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const body = await req.json();
    if (body.action === "sync_publishing_status") {
      const suppliedSecret = req.headers.get("x-cron-secret") || "";
      if (!suppliedSecret) return json({ error: "Unauthorized cron request." }, 401);
      const { data: authorized, error: authError } = await adminClient()
        .rpc("verify_youtube_sync_cron_secret", { p_secret: suppliedSecret });
      if (authError || authorized !== true) return json({ error: "Unauthorized cron request." }, 401);
      return await syncPublishingStatus();
    }
    if (body.action === "sync_new_uploads") {
      const suppliedSecret = req.headers.get("x-cron-secret") || "";
      if (!suppliedSecret) return json({ error: "Unauthorized cron request." }, 401);
      const { data: authorized, error: authError } = await adminClient()
        .rpc("verify_youtube_sync_cron_secret", { p_secret: suppliedSecret });
      if (authError || authorized !== true) return json({ error: "Unauthorized cron request." }, 401);
      return await syncAllConnectedChannelUploads();
    }
    const user = await requireUser(req);
    switch (body.action) {
      case "start": return await startConnection(user.id);
      case "status": return await connectionStatus(user.id);
      case "sync": return await syncChannels(user.id);
      case "map": return await mapChannel(user.id, body, req);
      case "analytics": return await analytics(user.id, body);
      case "channel_content": return await channelContent(user.id, body);
      case "youtube_review_queue": return await listYouTubeVideoReviewQueue(user.id);
      case "resolve_youtube_review": return await resolveYouTubeVideoReview(user.id, body);
      case "project_videos": return await listProjectVideos(user.id, body);
      case "link_project_video": return await linkProjectVideo(user.id, body);
      case "unlink_project_video": return await unlinkProjectVideo(user.id, body);
      case "project_analytics": return await projectAnalytics(user.id, body);
      case "sync_my_publishing_status": return await syncPublishingStatus(user.id);
      case "disconnect": return await disconnect(user.id);
      default: return json({ error: "Unknown action." }, 400);
    }
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "YouTube integration request failed." }, 401);
  }
}

Deno.serve(async (req: Request) => {
  const response = await handleRequest(req);
  return applyCors(response, req);
});