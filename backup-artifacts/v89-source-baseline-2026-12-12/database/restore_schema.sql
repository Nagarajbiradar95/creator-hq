-- Studio Nexus schema restore baseline. Generated from live Supabase catalog on 2026-12-12.
-- Schema-only export. No table rows, credentials, OAuth tokens, vault secrets, or Storage object bytes.
-- Apply only to a fresh/controlled Supabase project after reviewing Supabase-managed dependencies.
create schema if not exists public;
create schema if not exists private;

create table if not exists "private"."instagram_oauth_states" (
  "state_hash" text not null,
  "user_id" uuid not null,
  "expires_at" timestamp with time zone not null,
  "created_at" timestamp with time zone default now() not null
);
create table if not exists "private"."instagram_tokens" (
  "connection_id" uuid not null,
  "user_id" uuid not null,
  "encrypted_access_token" text not null,
  "expires_at" timestamp with time zone not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
create table if not exists "public"."channels" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid default auth.uid() not null,
  "name" text not null,
  "handle" text,
  "slug" text not null,
  "created_at" timestamp with time zone default now(),
  "desc" text
);
create table if not exists "public"."instagram_connections" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "instagram_user_id" text not null,
  "username" text not null,
  "account_type" text,
  "profile_picture_url" text,
  "biography" text,
  "website" text,
  "followers_count" bigint default 0 not null,
  "follows_count" bigint default 0 not null,
  "media_count" bigint default 0 not null,
  "granted_scopes" text[] default '{}'::text[] not null,
  "account_insights" jsonb default '{}'::jsonb not null,
  "connected_at" timestamp with time zone default now() not null,
  "token_expires_at" timestamp with time zone,
  "last_synced_at" timestamp with time zone,
  "updated_at" timestamp with time zone default now() not null
);
create table if not exists "public"."instagram_posts" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid default auth.uid() not null,
  "project_id" uuid,
  "title" text not null,
  "content_type" text default 'Reel'::text not null,
  "status" text default 'Idea'::text not null,
  "scheduled_at" timestamp with time zone,
  "published_at" timestamp with time zone,
  "instagram_url" text,
  "caption" text,
  "hashtags" text,
  "notes" text,
  "views" bigint default 0 not null,
  "reach" bigint default 0 not null,
  "likes" bigint default 0 not null,
  "comments" bigint default 0 not null,
  "shares" bigint default 0 not null,
  "saves" bigint default 0 not null,
  "profile_visits" bigint default 0 not null,
  "metrics_updated_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "instagram_media_id" text,
  "media_type" text,
  "media_url" text,
  "thumbnail_url" text,
  "is_api_imported" boolean default false not null,
  "verification_status" text default 'unverified'::text not null,
  "last_meta_sync_at" timestamp with time zone,
  "sync_error" text
);
create table if not exists "public"."instagram_tasks" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid default auth.uid() not null,
  "weekend_start" date not null,
  "task_date" date not null,
  "template_key" text,
  "task_title" text not null,
  "category" text default 'Planning'::text not null,
  "status" text default 'To do'::text not null,
  "notes" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);
create table if not exists "public"."project_publications" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid default auth.uid() not null,
  "project_id" uuid not null,
  "format" text not null,
  "platform" text default 'YouTube'::text not null,
  "scheduled_at" timestamp with time zone,
  "status" text default 'Pending'::text not null,
  "published_url" text,
  "notes" text,
  "created_at" timestamp with time zone default now(),
  "published_at" timestamp with time zone,
  "youtube_video_id" text,
  "last_youtube_sync_at" timestamp with time zone,
  "verification_status" text default 'unverified'::text not null,
  "last_platform_sync_at" timestamp with time zone,
  "sync_error" text
);
create table if not exists "public"."project_youtube_videos" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "project_id" uuid not null,
  "youtube_channel_id" text not null,
  "youtube_video_id" text not null,
  "title" text not null,
  "video_url" text not null,
  "privacy_status" text,
  "published_at" timestamp with time zone,
  "scheduled_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "publication_id" uuid,
  "upload_status" text,
  "last_synced_at" timestamp with time zone,
  "sync_error" text
);
create table if not exists "public"."projects" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid default auth.uid() not null,
  "channel_id" uuid not null,
  "project_code" text not null,
  "title" text not null,
  "production_status" text default 'Planned'::text not null,
  "publishing_status" text default 'Pending'::text not null,
  "progress" numeric(5,2) default 0 not null,
  "notes" text,
  "metadata" jsonb default '{}'::jsonb not null,
  "created_at" timestamp with time zone default now(),
  "updated_at" timestamp with time zone default now(),
  "completed_at" timestamp with time zone
);
create table if not exists "public"."publication_history" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "project_id" uuid,
  "source_table" text not null,
  "source_record_id" uuid not null,
  "platform" text not null,
  "event_type" text not null,
  "previous_status" text,
  "new_status" text,
  "scheduled_at" timestamp with time zone,
  "published_at" timestamp with time zone,
  "external_post_id" text,
  "external_url" text,
  "details" jsonb default '{}'::jsonb not null,
  "created_at" timestamp with time zone default now() not null
);
create table if not exists "public"."studio_nexus_handoff" (
  "user_id" uuid not null,
  "memory" jsonb default '{}'::jsonb not null,
  "updated_at" timestamp with time zone default now() not null
);
create table if not exists "public"."youtube_channels" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "channel_id" text not null,
  "channel_title" text not null,
  "description" text,
  "custom_url" text,
  "thumbnail_url" text,
  "published_at" timestamp with time zone,
  "subscriber_count" bigint,
  "view_count" bigint,
  "video_count" bigint,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "last_synced_at" timestamp with time zone default now() not null,
  "studio_channel_id" uuid
);
create table if not exists "public"."youtube_connections" (
  "user_id" uuid not null,
  "google_sub" text not null,
  "google_email" text,
  "encrypted_refresh_token" text not null,
  "granted_scopes" text[] default '{}'::text[] not null,
  "connected_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "last_synced_at" timestamp with time zone,
  "id" uuid default gen_random_uuid() not null,
  "channel_id" text not null
);
create table if not exists "public"."youtube_instagram_registry" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid default auth.uid() not null,
  "registry_code" text not null,
  "youtube_source" text not null,
  "instagram_title" text not null,
  "youtube_status" text not null,
  "instagram_status" text not null,
  "project_id" uuid,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "video_duration" text,
  "youtube_published_at" timestamp with time zone,
  "youtube_scheduled_at" timestamp with time zone,
  "instagram_published_at" timestamp with time zone,
  "manual_update" text default 'None'::text not null,
  "instagram_source_status" text
);
create table if not exists "public"."youtube_oauth_states" (
  "state_hash" text not null,
  "user_id" uuid not null,
  "code_verifier" text not null,
  "expires_at" timestamp with time zone not null,
  "created_at" timestamp with time zone default now() not null
);
create table if not exists "public"."youtube_video_review_queue" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "youtube_channel_id" text not null,
  "youtube_video_id" text not null,
  "video_title" text not null,
  "video_url" text not null,
  "thumbnail_url" text,
  "privacy_status" text,
  "upload_status" text,
  "scheduled_at" timestamp with time zone,
  "published_at" timestamp with time zone,
  "candidate_projects" jsonb default '[]'::jsonb not null,
  "review_status" text default 'needs_review'::text not null,
  "resolved_project_id" uuid,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

alter table "private"."instagram_oauth_states" add constraint "instagram_oauth_states_pkey" PRIMARY KEY (state_hash);
alter table "private"."instagram_oauth_states" add constraint "instagram_oauth_states_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "private"."instagram_tokens" add constraint "instagram_tokens_connection_id_fkey" FOREIGN KEY (connection_id) REFERENCES instagram_connections(id) ON DELETE CASCADE;
alter table "private"."instagram_tokens" add constraint "instagram_tokens_pkey" PRIMARY KEY (connection_id);
alter table "private"."instagram_tokens" add constraint "instagram_tokens_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."channels" add constraint "channels_pkey" PRIMARY KEY (id);
alter table "public"."channels" add constraint "channels_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."channels" add constraint "channels_user_id_slug_key" UNIQUE (user_id, slug);
alter table "public"."instagram_connections" add constraint "instagram_connections_pkey" PRIMARY KEY (id);
alter table "public"."instagram_connections" add constraint "instagram_connections_user_account_key" UNIQUE (user_id, instagram_user_id);
alter table "public"."instagram_connections" add constraint "instagram_connections_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."instagram_posts" add constraint "instagram_posts_comments_check" CHECK (comments >= 0);
alter table "public"."instagram_posts" add constraint "instagram_posts_content_type_check" CHECK (content_type = ANY (ARRAY['Reel'::text, 'Story'::text, 'Carousel'::text, 'Post'::text]));
alter table "public"."instagram_posts" add constraint "instagram_posts_likes_check" CHECK (likes >= 0);
alter table "public"."instagram_posts" add constraint "instagram_posts_pkey" PRIMARY KEY (id);
alter table "public"."instagram_posts" add constraint "instagram_posts_profile_visits_check" CHECK (profile_visits >= 0);
alter table "public"."instagram_posts" add constraint "instagram_posts_project_id_fkey" FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL;
alter table "public"."instagram_posts" add constraint "instagram_posts_reach_check" CHECK (reach >= 0);
alter table "public"."instagram_posts" add constraint "instagram_posts_saves_check" CHECK (saves >= 0);
alter table "public"."instagram_posts" add constraint "instagram_posts_shares_check" CHECK (shares >= 0);
alter table "public"."instagram_posts" add constraint "instagram_posts_status_check" CHECK (status = ANY (ARRAY['Idea'::text, 'In Production'::text, 'Ready'::text, 'Scheduled'::text, 'Published'::text]));
alter table "public"."instagram_posts" add constraint "instagram_posts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."instagram_posts" add constraint "instagram_posts_verification_status_check" CHECK (verification_status = ANY (ARRAY['unverified'::text, 'verified'::text, 'manual_confirmed'::text, 'error'::text]));
alter table "public"."instagram_posts" add constraint "instagram_posts_views_check" CHECK (views >= 0);
alter table "public"."instagram_tasks" add constraint "instagram_tasks_pkey" PRIMARY KEY (id);
alter table "public"."instagram_tasks" add constraint "instagram_tasks_status_check" CHECK (status = ANY (ARRAY['To do'::text, 'In progress'::text, 'Done'::text]));
alter table "public"."instagram_tasks" add constraint "instagram_tasks_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."project_publications" add constraint "project_publications_pkey" PRIMARY KEY (id);
alter table "public"."project_publications" add constraint "project_publications_project_id_fkey" FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
alter table "public"."project_publications" add constraint "project_publications_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."project_publications" add constraint "project_publications_verification_status_check" CHECK (verification_status = ANY (ARRAY['unverified'::text, 'verified'::text, 'manual_confirmed'::text, 'error'::text]));
alter table "public"."project_youtube_videos" add constraint "project_youtube_videos_pkey" PRIMARY KEY (id);
alter table "public"."project_youtube_videos" add constraint "project_youtube_videos_project_id_fkey" FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE;
alter table "public"."project_youtube_videos" add constraint "project_youtube_videos_publication_id_fkey" FOREIGN KEY (publication_id) REFERENCES project_publications(id) ON DELETE SET NULL;
alter table "public"."project_youtube_videos" add constraint "project_youtube_videos_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."project_youtube_videos" add constraint "project_youtube_videos_user_id_youtube_video_id_key" UNIQUE (user_id, youtube_video_id);
alter table "public"."projects" add constraint "projects_channel_id_fkey" FOREIGN KEY (channel_id) REFERENCES channels(id) ON DELETE CASCADE;
alter table "public"."projects" add constraint "projects_channel_id_project_code_key" UNIQUE (channel_id, project_code);
alter table "public"."projects" add constraint "projects_pkey" PRIMARY KEY (id);
alter table "public"."projects" add constraint "projects_progress_check" CHECK (progress >= 0::numeric AND progress <= 100::numeric);
alter table "public"."projects" add constraint "projects_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."publication_history" add constraint "publication_history_event_type_check" CHECK (event_type = ANY (ARRAY['schedule_created'::text, 'schedule_updated'::text, 'rescheduled'::text, 'manual_publish_confirmation'::text, 'platform_verified'::text, 'verification_error'::text, 'status_changed'::text]));
alter table "public"."publication_history" add constraint "publication_history_pkey" PRIMARY KEY (id);
alter table "public"."publication_history" add constraint "publication_history_platform_check" CHECK (platform = ANY (ARRAY['YouTube'::text, 'Instagram'::text]));
alter table "public"."publication_history" add constraint "publication_history_project_id_fkey" FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL;
alter table "public"."publication_history" add constraint "publication_history_source_table_check" CHECK (source_table = ANY (ARRAY['project_publications'::text, 'instagram_posts'::text]));
alter table "public"."publication_history" add constraint "publication_history_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."studio_nexus_handoff" add constraint "studio_nexus_handoff_pkey" PRIMARY KEY (user_id);
alter table "public"."studio_nexus_handoff" add constraint "studio_nexus_handoff_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."youtube_channels" add constraint "youtube_channels_pkey" PRIMARY KEY (id);
alter table "public"."youtube_channels" add constraint "youtube_channels_studio_channel_id_fkey" FOREIGN KEY (studio_channel_id) REFERENCES channels(id) ON DELETE SET NULL;
alter table "public"."youtube_channels" add constraint "youtube_channels_user_id_channel_id_key" UNIQUE (user_id, channel_id);
alter table "public"."youtube_channels" add constraint "youtube_channels_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."youtube_connections" add constraint "youtube_connections_pkey" PRIMARY KEY (id);
alter table "public"."youtube_connections" add constraint "youtube_connections_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."youtube_instagram_registry" add constraint "youtube_instagram_registry_instagram_status_check" CHECK (instagram_status = ANY (ARRAY['Published'::text, 'Ready'::text, 'Not confirmed'::text, 'Rejected'::text]));
alter table "public"."youtube_instagram_registry" add constraint "youtube_instagram_registry_manual_update_check" CHECK (manual_update = ANY (ARRAY['None'::text, 'Rejected'::text]));
alter table "public"."youtube_instagram_registry" add constraint "youtube_instagram_registry_pkey" PRIMARY KEY (id);
alter table "public"."youtube_instagram_registry" add constraint "youtube_instagram_registry_project_id_fkey" FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL;
alter table "public"."youtube_instagram_registry" add constraint "youtube_instagram_registry_user_code_unique" UNIQUE (user_id, registry_code);
alter table "public"."youtube_instagram_registry" add constraint "youtube_instagram_registry_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."youtube_instagram_registry" add constraint "youtube_instagram_registry_youtube_status_check" CHECK (youtube_status = ANY (ARRAY['Published'::text, 'Scheduled'::text, 'Planned'::text]));
alter table "public"."youtube_oauth_states" add constraint "youtube_oauth_states_pkey" PRIMARY KEY (state_hash);
alter table "public"."youtube_oauth_states" add constraint "youtube_oauth_states_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table "public"."youtube_video_review_queue" add constraint "youtube_video_review_queue_pkey" PRIMARY KEY (id);
alter table "public"."youtube_video_review_queue" add constraint "youtube_video_review_queue_resolved_project_id_fkey" FOREIGN KEY (resolved_project_id) REFERENCES projects(id) ON DELETE SET NULL;
alter table "public"."youtube_video_review_queue" add constraint "youtube_video_review_queue_review_status_check" CHECK (review_status = ANY (ARRAY['needs_review'::text, 'linked'::text, 'dismissed'::text]));
alter table "public"."youtube_video_review_queue" add constraint "youtube_video_review_queue_user_id_youtube_video_id_key" UNIQUE (user_id, youtube_video_id);

CREATE INDEX instagram_posts_project_id_idx ON public.instagram_posts USING btree (project_id);
CREATE UNIQUE INDEX instagram_posts_user_media_key ON public.instagram_posts USING btree (user_id, instagram_media_id);
CREATE INDEX instagram_posts_user_schedule_idx ON public.instagram_posts USING btree (user_id, scheduled_at);
CREATE INDEX instagram_posts_user_status_idx ON public.instagram_posts USING btree (user_id, status);
CREATE INDEX instagram_tasks_weekend_idx ON public.instagram_tasks USING btree (user_id, weekend_start, task_date);
CREATE UNIQUE INDEX instagram_tasks_weekend_template_uidx ON public.instagram_tasks USING btree (user_id, weekend_start, template_key) WHERE (template_key IS NOT NULL);
CREATE UNIQUE INDEX instagram_tasks_weekend_template_unique ON public.instagram_tasks USING btree (user_id, weekend_start, template_key);
CREATE INDEX idx_publications_project ON public.project_publications USING btree (project_id);
CREATE INDEX idx_publications_schedule ON public.project_publications USING btree (scheduled_at);
CREATE INDEX project_youtube_videos_channel_idx ON public.project_youtube_videos USING btree (user_id, youtube_channel_id);
CREATE INDEX project_youtube_videos_project_idx ON public.project_youtube_videos USING btree (user_id, project_id);
CREATE INDEX project_youtube_videos_publication_idx ON public.project_youtube_videos USING btree (user_id, publication_id) WHERE (publication_id IS NOT NULL);
CREATE UNIQUE INDEX project_youtube_videos_publication_uidx ON public.project_youtube_videos USING btree (user_id, publication_id) WHERE (publication_id IS NOT NULL);
CREATE INDEX idx_projects_channel ON public.projects USING btree (channel_id);
CREATE INDEX projects_user_completed_at_idx ON public.projects USING btree (user_id, completed_at) WHERE (completed_at IS NOT NULL);
CREATE INDEX publication_history_record_idx ON public.publication_history USING btree (source_table, source_record_id);
CREATE INDEX publication_history_user_created_idx ON public.publication_history USING btree (user_id, created_at DESC);
CREATE INDEX youtube_channels_studio_channel_idx ON public.youtube_channels USING btree (studio_channel_id);
CREATE INDEX youtube_channels_user_id_idx ON public.youtube_channels USING btree (user_id);
CREATE UNIQUE INDEX youtube_connections_user_channel_uidx ON public.youtube_connections USING btree (user_id, channel_id);
CREATE INDEX youtube_connections_user_id_idx ON public.youtube_connections USING btree (user_id);
CREATE INDEX youtube_instagram_registry_project_idx ON public.youtube_instagram_registry USING btree (user_id, project_id);
CREATE INDEX youtube_oauth_states_expiry_idx ON public.youtube_oauth_states USING btree (expires_at);
CREATE INDEX youtube_video_review_queue_user_status_idx ON public.youtube_video_review_queue USING btree (user_id, review_status, updated_at DESC);

alter table "private"."instagram_oauth_states" enable row level security;
alter table "private"."instagram_tokens" enable row level security;
alter table "public"."channels" enable row level security;
alter table "public"."instagram_connections" enable row level security;
alter table "public"."instagram_posts" enable row level security;
alter table "public"."instagram_tasks" enable row level security;
alter table "public"."project_publications" enable row level security;
alter table "public"."project_youtube_videos" enable row level security;
alter table "public"."projects" enable row level security;
alter table "public"."publication_history" enable row level security;
alter table "public"."studio_nexus_handoff" enable row level security;
alter table "public"."youtube_channels" enable row level security;
alter table "public"."youtube_connections" enable row level security;
alter table "public"."youtube_instagram_registry" enable row level security;
alter table "public"."youtube_oauth_states" enable row level security;
alter table "public"."youtube_video_review_queue" enable row level security;

create policy "Users manage their own channels" on "public"."channels" for ALL to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "instagram_connections_owner_select" on "public"."instagram_connections" for SELECT to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can delete their own Instagram posts" on "public"."instagram_posts" for DELETE to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can insert their own Instagram posts" on "public"."instagram_posts" for INSERT to "authenticated" with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can update their own Instagram posts" on "public"."instagram_posts" for UPDATE to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can view their own Instagram posts" on "public"."instagram_posts" for SELECT to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id));
create policy "instagram_tasks_owner_all" on "public"."instagram_tasks" for ALL to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users manage their own publications" on "public"."project_publications" for ALL to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id)) with check (((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_publications.project_id) AND (p.user_id = ( SELECT auth.uid() AS uid)))))));
create policy "Users can search their own linked YouTube videos" on "public"."project_youtube_videos" for SELECT to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users manage their own projects" on "public"."projects" for ALL to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id)) with check (((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1
   FROM channels c
  WHERE ((c.id = projects.channel_id) AND (c.user_id = ( SELECT auth.uid() AS uid)))))));
create policy "Users can add their own publication history" on "public"."publication_history" for INSERT to "authenticated" with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can view their own publication history" on "public"."publication_history" for SELECT to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users manage their own Studio Nexus handoff" on "public"."studio_nexus_handoff" for ALL to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can view their own YouTube channels" on "public"."youtube_channels" for SELECT to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can add to their platform registry" on "public"."youtube_instagram_registry" for INSERT to "authenticated" with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can delete from their platform registry" on "public"."youtube_instagram_registry" for DELETE to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can update their platform registry" on "public"."youtube_instagram_registry" for UPDATE to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can view their platform registry" on "public"."youtube_instagram_registry" for SELECT to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can read own YouTube video review queue" on "public"."youtube_video_review_queue" for SELECT to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id));
create policy "Users can update own YouTube video review queue" on "public"."youtube_video_review_queue" for UPDATE to "authenticated" using ((( SELECT auth.uid() AS uid) = user_id)) with check ((( SELECT auth.uid() AS uid) = user_id));

CREATE OR REPLACE FUNCTION public.apply_youtube_instagram_manual_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.manual_update = 'Rejected' then
    new.instagram_status := 'Rejected';
  else
    if tg_op = 'INSERT' then
      new.instagram_source_status := coalesce(new.instagram_source_status, new.instagram_status, 'Not confirmed');
    elsif new.instagram_status is distinct from old.instagram_status
       and new.instagram_source_status is not distinct from old.instagram_source_status then
      new.instagram_source_status := new.instagram_status;
    end if;
    new.instagram_status := coalesce(new.instagram_source_status, new.instagram_status, 'Not confirmed');
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.capture_project_completion_timestamp()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'INSERT' then
    if new.production_status is distinct from 'Completed' then
      new.completed_at := null;
    end if;
    -- An insert already marked Completed is not assigned a date:
    -- its real completion time may predate registration.
  else
    if new.production_status = 'Completed'
       and old.production_status is distinct from 'Completed' then
      new.completed_at := statement_timestamp();
    elsif new.production_status is distinct from 'Completed' then
      new.completed_at := null;
    else
      -- Preserve a previously recorded timestamp while the status stays Completed.
      new.completed_at := old.completed_at;
    end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.instagram_delete_oauth_state(p_state_hash text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from private.instagram_oauth_states where state_hash = p_state_hash;
$function$;

CREATE OR REPLACE FUNCTION public.instagram_get_oauth_state(p_state_hash text)
 RETURNS TABLE(user_id uuid, expires_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.user_id, s.expires_at
  from private.instagram_oauth_states s
  where s.state_hash = p_state_hash
  limit 1;
$function$;

CREATE OR REPLACE FUNCTION public.instagram_get_token(p_connection_id uuid, p_user_id uuid)
 RETURNS TABLE(encrypted_access_token text, expires_at timestamp with time zone)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.encrypted_access_token, t.expires_at
  from private.instagram_tokens t
  where t.connection_id = p_connection_id and t.user_id = p_user_id
  limit 1;
$function$;

CREATE OR REPLACE FUNCTION public.instagram_store_oauth_state(p_state_hash text, p_user_id uuid, p_expires_at timestamp with time zone)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  insert into private.instagram_oauth_states(state_hash, user_id, expires_at)
  values (p_state_hash, p_user_id, p_expires_at);
$function$;

CREATE OR REPLACE FUNCTION public.instagram_store_token(p_connection_id uuid, p_user_id uuid, p_encrypted_access_token text, p_expires_at timestamp with time zone)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  insert into private.instagram_tokens(connection_id, user_id, encrypted_access_token, expires_at, updated_at)
  values (p_connection_id, p_user_id, p_encrypted_access_token, p_expires_at, now())
  on conflict (connection_id) do update
    set user_id = excluded.user_id,
        encrypted_access_token = excluded.encrypted_access_token,
        expires_at = excluded.expires_at,
        updated_at = now();
$function$;

CREATE OR REPLACE FUNCTION public.instagram_update_token(p_connection_id uuid, p_user_id uuid, p_encrypted_access_token text, p_expires_at timestamp with time zone)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update private.instagram_tokens
  set encrypted_access_token = p_encrypted_access_token,
      expires_at = p_expires_at,
      updated_at = now()
  where connection_id = p_connection_id and user_id = p_user_id;
$function$;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_instagram_published_date_to_registry()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.status = 'Published'
     and new.published_at is not null
     and new.instagram_media_id is not null
     and new.is_api_imported = true
     and new.verification_status = 'verified' then

    update public.youtube_instagram_registry r
    set instagram_published_at = new.published_at,
        instagram_source_status = 'Published',
        instagram_status = case when r.manual_update = 'Rejected' then 'Rejected' else 'Published' end,
        updated_at = now()
    where r.user_id = new.user_id
      and (
        r.project_id = new.project_id
        or exists (
          select 1
          from public.projects ir_project
          where ir_project.user_id = r.user_id
            and ir_project.channel_id = '7fff6981-3dfa-40ed-b93c-e00093fb2fe4'::uuid
            and ir_project.project_code = r.registry_code
            and ir_project.id = new.project_id
        )
      );
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.verify_youtube_sync_cron_secret(p_secret text)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'vault'
AS $function$
  select exists (
    select 1
    from vault.decrypted_secrets
    where name = 'youtube_sync_cron_secret'
      and decrypted_secret = p_secret
  );
$function$;


CREATE TRIGGER trg_sync_instagram_published_date_to_registry AFTER INSERT OR UPDATE OF status, published_at, instagram_media_id, is_api_imported, verification_status, project_id ON instagram_posts FOR EACH ROW EXECUTE FUNCTION sync_instagram_published_date_to_registry();
CREATE TRIGGER projects_capture_completion_timestamp BEFORE INSERT OR UPDATE OF production_status ON projects FOR EACH ROW EXECUTE FUNCTION capture_project_completion_timestamp();
CREATE TRIGGER trg_apply_youtube_instagram_manual_update BEFORE INSERT OR UPDATE ON youtube_instagram_registry FOR EACH ROW EXECUTE FUNCTION apply_youtube_instagram_manual_update();