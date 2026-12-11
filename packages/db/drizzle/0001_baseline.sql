CREATE TABLE "deleted_summoners" (
	"deleted_at" timestamp DEFAULT now() NOT NULL,
	"puuid" varchar(100) PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE "esports_game_frames" (
	"blue_barons" smallint NOT NULL,
	"blue_dragons" text[] NOT NULL,
	"blue_gold" integer NOT NULL,
	"blue_inhibitors" smallint NOT NULL,
	"blue_kills" smallint NOT NULL,
	"blue_towers" smallint NOT NULL,
	"game_id" varchar(32) NOT NULL,
	"minute" smallint NOT NULL,
	"red_barons" smallint NOT NULL,
	"red_dragons" text[] NOT NULL,
	"red_gold" integer NOT NULL,
	"red_inhibitors" smallint NOT NULL,
	"red_kills" smallint NOT NULL,
	"red_towers" smallint NOT NULL,
	CONSTRAINT "esports_game_frames_game_id_minute_pk" PRIMARY KEY("game_id","minute")
);
--> statement-breakpoint
CREATE TABLE "esports_games" (
	"blue_team_code" varchar(16) NOT NULL,
	"blue_team_id" varchar(32) NOT NULL,
	"blue_won" boolean NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"duration_min" real NOT NULL,
	"game_id" varchar(32) PRIMARY KEY NOT NULL,
	"league_slug" varchar(64) NOT NULL,
	"match_id" varchar(32) NOT NULL,
	"patch" varchar(32),
	"played_at" timestamp NOT NULL,
	"red_team_code" varchar(16) NOT NULL,
	"red_team_id" varchar(32) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "esports_win_models" (
	"games" integer NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"metrics" jsonb NOT NULL,
	"trained_at" timestamp DEFAULT now() NOT NULL,
	"weights" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leagues" (
	"created_at" timestamp DEFAULT now() NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"is_official" boolean DEFAULT false NOT NULL,
	"level" varchar(25),
	"name" varchar(255) NOT NULL,
	"region_code" varchar(10),
	"short_name" varchar(50),
	"slug" varchar(100) NOT NULL,
	"updated_at" timestamp,
	CONSTRAINT "leagues_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "summoners_match_info" (
	"assists" integer,
	"champion_id" integer,
	"champ_level" integer,
	"created_at" timestamp DEFAULT now(),
	"damage_per_minute" real,
	"deaths" integer,
	"double_kills" integer,
	"game_name" varchar(50),
	"game_start_time" timestamp,
	"gold_earned" integer,
	"gold_per_minute" real,
	"id" serial PRIMARY KEY NOT NULL,
	"item0" integer,
	"item1" integer,
	"item2" integer,
	"item3" integer,
	"item4" integer,
	"item5" integer,
	"item6" integer,
	"kda" real,
	"kills" integer,
	"summoners_match_list_id" integer,
	"patch" varchar(16),
	"penta_kills" integer,
	"primary_perk1" integer,
	"primary_perk2" integer,
	"primary_perk3" integer,
	"primary_perk4" integer,
	"primary_style" integer,
	"puuid" varchar(100),
	"quadra_kills" integer,
	"role_bound_item" integer,
	"rune_defense" integer,
	"rune_flex" integer,
	"rune_offense" integer,
	"sub_perk1" integer,
	"sub_perk2" integer,
	"sub_style" integer,
	"summoner1_casts" integer,
	"summoner1_id" integer,
	"summoner2_casts" integer,
	"summoner2_id" integer,
	"summoner_id" varchar(100),
	"tag_line" varchar(50),
	"team_id" integer,
	"team_position" varchar(20),
	"total_ally_jungle_minions_killed" integer,
	"total_damage_dealt" integer,
	"total_damage_dealt_to_champions" integer,
	"total_damage_taken" integer,
	"total_enemy_jungle_minions_killed" integer,
	"total_minions_killed" integer,
	"triple_kills" integer,
	"updated_at" timestamp,
	"vision_score" integer,
	"wards_killed" integer,
	"wards_placed" integer
);
--> statement-breakpoint
CREATE TABLE "summoners_match_list" (
	"created_at" timestamp DEFAULT now(),
	"game_duration_minutes" integer,
	"game_duration_seconds" integer,
	"game_start_time" timestamp,
	"game_version" varchar(128),
	"id" serial PRIMARY KEY NOT NULL,
	"is_fetched_match_info" boolean DEFAULT false,
	"is_fetched_match_timeline" boolean DEFAULT false,
	"match_id" varchar(128) NOT NULL,
	"queue_id" integer,
	"region" varchar(128) NOT NULL,
	"updated_at" timestamp,
	CONSTRAINT "summoners_match_list_match_id_unique" UNIQUE("match_id")
);
--> statement-breakpoint
CREATE TABLE "summoners_match_list_summoner" (
	"created_at" timestamp DEFAULT now() NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"summoners_match_list_id" integer NOT NULL,
	"summoner_id" varchar(100) NOT NULL,
	"updated_at" timestamp,
	CONSTRAINT "match_list_summoner_unique" UNIQUE("summoners_match_list_id","summoner_id")
);
--> statement-breakpoint
CREATE TABLE "player_nationalities" (
	"country_code" char(2) NOT NULL,
	"player_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "player_pentakill_videos" (
	"champion_id" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"player_id" integer NOT NULL,
	"updated_at" timestamp,
	"url" varchar(512) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "player_social_links" (
	"created_at" timestamp DEFAULT now() NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"link" varchar(512) NOT NULL,
	"platform" varchar(50) NOT NULL,
	"player_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "players" (
	"birthdate" date,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"deathdate" date,
	"id" integer PRIMARY KEY NOT NULL,
	"is_retired" boolean DEFAULT false NOT NULL,
	"peak_league_points" integer,
	"peak_lp" integer DEFAULT 0 NOT NULL,
	"peak_rank" varchar(50),
	"peak_region" varchar(10),
	"peak_split_id" integer,
	"photo" varchar(512),
	"real_name" varchar(255),
	"role" varchar(25),
	"roster_name" varchar(255),
	"slug" varchar(100) NOT NULL,
	"source" varchar(20) DEFAULT 'fandom' NOT NULL,
	"team_id" integer,
	"updated_at" timestamp,
	"women_league" boolean
);
--> statement-breakpoint
CREATE TABLE "profile_requests" (
	"created_at" timestamp DEFAULT now() NOT NULL,
	"discord" varchar(64),
	"ghost_name" varchar(64),
	"id" serial PRIMARY KEY NOT NULL,
	"note" text,
	"role" varchar(16),
	"roster_name" varchar(64) NOT NULL,
	"social_links" text,
	"status" varchar(16) DEFAULT 'pending' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scoreboard_players" (
	"assists" integer DEFAULT 0 NOT NULL,
	"champion" varchar(64) NOT NULL,
	"cs" integer DEFAULT 0 NOT NULL,
	"damage_to_champions" integer DEFAULT 0 NOT NULL,
	"deaths" integer DEFAULT 0 NOT NULL,
	"game_length_min" double precision,
	"gold" integer DEFAULT 0 NOT NULL,
	"kills" integer DEFAULT 0 NOT NULL,
	"overview_page" varchar(255) NOT NULL,
	"played_at" timestamp,
	"player_id" integer NOT NULL,
	"player_link" varchar(255) NOT NULL,
	"role" varchar(32),
	"team" varchar(255),
	"team_gold" integer DEFAULT 0 NOT NULL,
	"team_kills" integer DEFAULT 0 NOT NULL,
	"tournament" varchar(255),
	"unique_line" varchar(255) PRIMARY KEY NOT NULL,
	"vision_score" integer DEFAULT 0 NOT NULL,
	"win" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "seasons" (
	"created_at" timestamp DEFAULT now() NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(191) NOT NULL,
	"order" integer NOT NULL,
	"updated_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "split_region_windows" (
	"archived_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"end_at" timestamp,
	"id" serial PRIMARY KEY NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"region_code" varchar(10) NOT NULL,
	"split_id" integer NOT NULL,
	"updated_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "splits" (
	"created_at" timestamp DEFAULT now() NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"is_current" boolean DEFAULT false NOT NULL,
	"name" varchar(191),
	"order" integer NOT NULL,
	"season_id" integer NOT NULL,
	"updated_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "summoner_archives" (
	"created_at" timestamp DEFAULT now() NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"peaked_lp" integer DEFAULT 0 NOT NULL,
	"rank" varchar(30),
	"region" varchar(10),
	"region_position" integer,
	"split_id" integer NOT NULL,
	"summoner_id" varchar(100) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "summoner_name_change_logs" (
	"created_at" timestamp DEFAULT now() NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"new_game_name" varchar(255) NOT NULL,
	"new_tag_line" varchar(20) NOT NULL,
	"old_game_name" varchar(255) NOT NULL,
	"old_tag_line" varchar(20) NOT NULL,
	"summoner_id" varchar(100) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "summoners" (
	"created_at" timestamp DEFAULT now() NOT NULL,
	"game_name" varchar(255) NOT NULL,
	"id" varchar(100) PRIMARY KEY NOT NULL,
	"identity_checked_at" timestamp,
	"league_points" integer DEFAULT 0,
	"losses" integer DEFAULT 0,
	"peaked_lp" integer DEFAULT 0,
	"peaked_rank" varchar(50),
	"player_id" integer,
	"profile_icon" integer,
	"rank" varchar(50),
	"region" varchar(10) NOT NULL,
	"summoner_level" integer,
	"tag_line" varchar(20) NOT NULL,
	"updated_at" timestamp,
	"wins" integer DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE "team_leagues" (
	"league_id" integer NOT NULL,
	"team_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teams_match_info" (
	"ban1" integer,
	"ban2" integer,
	"ban3" integer,
	"ban4" integer,
	"ban5" integer,
	"baron_kills" integer,
	"created_at" timestamp DEFAULT now(),
	"dragon_kills" integer,
	"id" serial PRIMARY KEY NOT NULL,
	"inhibitor_kills" integer,
	"summoners_match_list_id" integer,
	"rift_herald_kills" integer,
	"team_id" integer,
	"tower_kills" integer,
	"updated_at" timestamp,
	"void_monster_kills" integer,
	"win" boolean,
	CONSTRAINT "team_match_unique" UNIQUE("team_id","summoners_match_list_id")
);
--> statement-breakpoint
CREATE TABLE "team_social_links" (
	"created_at" timestamp DEFAULT now() NOT NULL,
	"id" serial PRIMARY KEY NOT NULL,
	"link" varchar(512) NOT NULL,
	"platform" varchar(50) NOT NULL,
	"team_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"created_at" timestamp DEFAULT now() NOT NULL,
	"has_organization" boolean DEFAULT false NOT NULL,
	"id" integer PRIMARY KEY NOT NULL,
	"is_disbanded" boolean DEFAULT false NOT NULL,
	"is_renamed" boolean DEFAULT false NOT NULL,
	"logo" varchar(512),
	"name" varchar(255) NOT NULL,
	"region_code" varchar(10),
	"short_name" varchar(50),
	"slug" varchar(100) NOT NULL,
	"updated_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "esports_game_frames" ADD CONSTRAINT "esports_game_frames_game_id_esports_games_game_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."esports_games"("game_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "summoners_match_info" ADD CONSTRAINT "summoners_match_info_summoner_id_summoners_id_fk" FOREIGN KEY ("summoner_id") REFERENCES "public"."summoners"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "summoners_match_info" ADD CONSTRAINT "summoners_match_info_summoners_match_list_id_summoners_match_li" FOREIGN KEY ("summoners_match_list_id") REFERENCES "public"."summoners_match_list"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "summoners_match_list_summoner" ADD CONSTRAINT "summoners_match_list_summoner_summoner_id_summoners_id_fk" FOREIGN KEY ("summoner_id") REFERENCES "public"."summoners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "summoners_match_list_summoner" ADD CONSTRAINT "summoners_match_list_summoner_summoners_match_list_id_summoners" FOREIGN KEY ("summoners_match_list_id") REFERENCES "public"."summoners_match_list"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_nationalities" ADD CONSTRAINT "player_nationalities_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_pentakill_videos" ADD CONSTRAINT "player_pentakill_videos_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_social_links" ADD CONSTRAINT "player_social_links_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "split_region_windows" ADD CONSTRAINT "split_region_windows_split_id_splits_id_fk" FOREIGN KEY ("split_id") REFERENCES "public"."splits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "splits" ADD CONSTRAINT "splits_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "summoner_archives" ADD CONSTRAINT "summoner_archives_split_id_splits_id_fk" FOREIGN KEY ("split_id") REFERENCES "public"."splits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "summoner_archives" ADD CONSTRAINT "summoner_archives_summoner_id_summoners_id_fk" FOREIGN KEY ("summoner_id") REFERENCES "public"."summoners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "summoner_name_change_logs" ADD CONSTRAINT "summoner_name_change_logs_summoner_id_summoners_id_fk" FOREIGN KEY ("summoner_id") REFERENCES "public"."summoners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "summoners" ADD CONSTRAINT "summoners_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_leagues" ADD CONSTRAINT "team_leagues_league_id_leagues_id_fk" FOREIGN KEY ("league_id") REFERENCES "public"."leagues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_leagues" ADD CONSTRAINT "team_leagues_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams_match_info" ADD CONSTRAINT "teams_match_info_summoners_match_list_id_summoners_match_list_i" FOREIGN KEY ("summoners_match_list_id") REFERENCES "public"."summoners_match_list"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_social_links" ADD CONSTRAINT "team_social_links_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "esports_games_played_at_idx" ON "esports_games" USING btree ("played_at");--> statement-breakpoint
CREATE INDEX "esports_games_match_idx" ON "esports_games" USING btree ("match_id");--> statement-breakpoint
CREATE INDEX "leagues_name_trgm_idx" ON "leagues" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "leagues_short_name_trgm_idx" ON "leagues" USING gin ("short_name" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "match_info_match_puuid_idx" ON "summoners_match_info" USING btree ("summoners_match_list_id","puuid") WHERE "summoners_match_info"."puuid" <> 'BOT';--> statement-breakpoint
CREATE INDEX "match_info_created_idx" ON "summoners_match_info" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "match_info_penta_idx" ON "summoners_match_info" USING btree ("penta_kills");--> statement-breakpoint
CREATE INDEX "match_info_match_list_idx" ON "summoners_match_info" USING btree ("summoners_match_list_id");--> statement-breakpoint
CREATE INDEX "match_info_position_idx" ON "summoners_match_info" USING btree ("team_position");--> statement-breakpoint
CREATE INDEX "match_info_summoner_idx" ON "summoners_match_info" USING btree ("summoner_id");--> statement-breakpoint
CREATE INDEX "match_info_champion_idx" ON "summoners_match_info" USING btree ("champion_id");--> statement-breakpoint
CREATE INDEX "match_info_team_compound_idx" ON "summoners_match_info" USING btree ("team_id","summoners_match_list_id");--> statement-breakpoint
CREATE INDEX "match_info_game_start_idx" ON "summoners_match_info" USING btree ("game_start_time");--> statement-breakpoint
CREATE INDEX "match_info_champ_start_idx" ON "summoners_match_info" USING btree ("champion_id","game_start_time");--> statement-breakpoint
CREATE INDEX "match_info_patch_start_idx" ON "summoners_match_info" USING btree ("patch","game_start_time");--> statement-breakpoint
CREATE INDEX "match_info_penta_patch_idx" ON "summoners_match_info" USING btree ("patch","game_start_time") WHERE penta_kills >= 1;--> statement-breakpoint
CREATE INDEX "match_info_champ_patch_start_idx" ON "summoners_match_info" USING btree ("champion_id","patch","game_start_time");--> statement-breakpoint
CREATE INDEX "match_info_summoner_patch_start_idx" ON "summoners_match_info" USING btree ("summoner_id","patch","game_start_time") WHERE summoner_id IS NOT NULL;--> statement-breakpoint
CREATE INDEX "match_info_ghost_candidate_idx" ON "summoners_match_info" USING btree ("game_start_time","puuid") WHERE summoner_id IS NULL AND puuid IS NOT NULL;--> statement-breakpoint
CREATE INDEX "match_list_region_idx" ON "summoners_match_list" USING btree ("region");--> statement-breakpoint
CREATE INDEX "match_list_version_idx" ON "summoners_match_list" USING btree ("game_version");--> statement-breakpoint
CREATE INDEX "match_list_fetched_info_idx" ON "summoners_match_list" USING btree ("is_fetched_match_info");--> statement-breakpoint
CREATE INDEX "match_list_fetched_timeline_idx" ON "summoners_match_list" USING btree ("is_fetched_match_timeline");--> statement-breakpoint
CREATE INDEX "match_list_duration_idx" ON "summoners_match_list" USING btree ("game_duration_minutes");--> statement-breakpoint
CREATE INDEX "match_list_game_start_idx" ON "summoners_match_list" USING btree ("game_start_time");--> statement-breakpoint
CREATE UNIQUE INDEX "player_nationalities_unique_idx" ON "player_nationalities" USING btree ("player_id","country_code");--> statement-breakpoint
CREATE INDEX "player_nationalities_code_idx" ON "player_nationalities" USING btree ("country_code");--> statement-breakpoint
CREATE INDEX "player_pentakill_videos_player_idx" ON "player_pentakill_videos" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "player_pentakill_videos_champion_idx" ON "player_pentakill_videos" USING btree ("champion_id");--> statement-breakpoint
CREATE UNIQUE INDEX "player_pentakill_videos_unique_idx" ON "player_pentakill_videos" USING btree ("player_id","champion_id","url");--> statement-breakpoint
CREATE INDEX "player_social_player_idx" ON "player_social_links" USING btree ("player_id");--> statement-breakpoint
CREATE UNIQUE INDEX "player_social_unique_idx" ON "player_social_links" USING btree ("player_id","platform");--> statement-breakpoint
CREATE UNIQUE INDEX "players_slug_idx" ON "players" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "players_slug_lower_idx" ON "players" USING btree (lower("slug"));--> statement-breakpoint
CREATE INDEX "players_source_idx" ON "players" USING btree ("source");--> statement-breakpoint
CREATE INDEX "players_team_idx" ON "players" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "players_roster_name_idx" ON "players" USING btree ("roster_name");--> statement-breakpoint
CREATE INDEX "players_peak_lp_idx" ON "players" USING btree ("peak_lp");--> statement-breakpoint
CREATE INDEX "players_roster_name_trgm_idx" ON "players" USING gin ("roster_name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "players_real_name_trgm_idx" ON "players" USING gin ("real_name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "profile_requests_status_idx" ON "profile_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "scoreboard_players_player_idx" ON "scoreboard_players" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "scoreboard_players_played_at_idx" ON "scoreboard_players" USING btree ("played_at");--> statement-breakpoint
CREATE UNIQUE INDEX "seasons_name_idx" ON "seasons" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "seasons_order_idx" ON "seasons" USING btree ("order");--> statement-breakpoint
CREATE UNIQUE INDEX "split_region_windows_unique_idx" ON "split_region_windows" USING btree ("split_id","region_code");--> statement-breakpoint
CREATE INDEX "split_region_windows_archived_idx" ON "split_region_windows" USING btree ("is_archived");--> statement-breakpoint
CREATE INDEX "split_region_windows_end_at_idx" ON "split_region_windows" USING btree ("end_at");--> statement-breakpoint
CREATE INDEX "splits_season_id_idx" ON "splits" USING btree ("season_id");--> statement-breakpoint
CREATE UNIQUE INDEX "splits_season_order_idx" ON "splits" USING btree ("season_id","order");--> statement-breakpoint
CREATE UNIQUE INDEX "summoner_archives_unique_idx" ON "summoner_archives" USING btree ("summoner_id","split_id");--> statement-breakpoint
CREATE INDEX "summoner_archives_rank_idx" ON "summoner_archives" USING btree ("rank");--> statement-breakpoint
CREATE INDEX "summoner_archives_split_idx" ON "summoner_archives" USING btree ("split_id");--> statement-breakpoint
CREATE INDEX "summoner_archives_summoner_idx" ON "summoner_archives" USING btree ("summoner_id");--> statement-breakpoint
CREATE INDEX "summoner_name_change_logs_summoner_idx" ON "summoner_name_change_logs" USING btree ("summoner_id");--> statement-breakpoint
CREATE INDEX "summoner_name_change_logs_created_idx" ON "summoner_name_change_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "summoner_name_change_old_name_trgm_idx" ON "summoner_name_change_logs" USING gin ("old_game_name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "summoners_riot_id_idx" ON "summoners" USING btree ("game_name","tag_line","region");--> statement-breakpoint
CREATE INDEX "summoners_player_idx" ON "summoners" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "summoners_region_idx" ON "summoners" USING btree ("region");--> statement-breakpoint
CREATE INDEX "summoners_updated_at_idx" ON "summoners" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "summoners_game_name_trgm_idx" ON "summoners" USING gin ("game_name" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "team_league_idx" ON "team_leagues" USING btree ("team_id","league_id");--> statement-breakpoint
CREATE INDEX "team_match_list_idx" ON "teams_match_info" USING btree ("summoners_match_list_id");--> statement-breakpoint
CREATE INDEX "team_social_team_idx" ON "team_social_links" USING btree ("team_id");--> statement-breakpoint
CREATE UNIQUE INDEX "team_social_unique_idx" ON "team_social_links" USING btree ("team_id","platform");--> statement-breakpoint
CREATE UNIQUE INDEX "teams_slug_idx" ON "teams" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "teams_region_idx" ON "teams" USING btree ("region_code");--> statement-breakpoint
CREATE INDEX "teams_name_trgm_idx" ON "teams" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "teams_short_name_trgm_idx" ON "teams" USING gin ("short_name" gin_trgm_ops);