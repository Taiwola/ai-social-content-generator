import { MigrationInterface, QueryRunner } from 'typeorm';

export class PersistOAuthRecords1797505000000 implements MigrationInterface {
  name = 'PersistOAuthRecords1797505000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "oauth_clients" ("client_id" character varying NOT NULL, "client_name" character varying NOT NULL, "client_type" character varying NOT NULL, "redirect_uris" text array NOT NULL, "allowed_scopes" text array NOT NULL, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_oauth_clients_client_id" PRIMARY KEY ("client_id"))`);
    await queryRunner.query(`CREATE TABLE "oauth_authorization_codes" ("id" uuid NOT NULL, "code_hash" character varying NOT NULL, "client_id" character varying NOT NULL, "user_id" character varying NOT NULL, "code_challenge" character varying NOT NULL, "code_challenge_method" character varying NOT NULL, "redirect_uri" character varying NOT NULL, "scope" text array NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "used_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "UQ_oauth_authorization_codes_code_hash" UNIQUE ("code_hash"), CONSTRAINT "PK_oauth_authorization_codes_id" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE TABLE "oauth_pending_authorizations" ("id" uuid NOT NULL, "user_id" character varying NOT NULL, "client_id" character varying NOT NULL, "redirect_uri" character varying NOT NULL, "scope" text array NOT NULL, "state" character varying NOT NULL, "code_challenge" character varying NOT NULL, "code_challenge_method" character varying NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "status" character varying NOT NULL, "decided_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_oauth_pending_authorizations_id" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE TABLE "oauth_refresh_tokens" ("id" uuid NOT NULL, "family_id" character varying NOT NULL, "token_hash" character varying NOT NULL, "client_id" character varying NOT NULL, "user_id" character varying NOT NULL, "scope" text array NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "revoked_at" TIMESTAMP WITH TIME ZONE, "replaced_by" character varying, CONSTRAINT "UQ_oauth_refresh_tokens_token_hash" UNIQUE ("token_hash"), CONSTRAINT "PK_oauth_refresh_tokens_id" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE INDEX "IDX_oauth_authorization_codes_expires_at" ON "oauth_authorization_codes" ("expires_at")`);
    await queryRunner.query(`CREATE INDEX "IDX_oauth_pending_authorizations_user_id" ON "oauth_pending_authorizations" ("user_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_oauth_refresh_tokens_family_id" ON "oauth_refresh_tokens" ("family_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_oauth_refresh_tokens_family_id"`);
    await queryRunner.query(`DROP INDEX "IDX_oauth_pending_authorizations_user_id"`);
    await queryRunner.query(`DROP INDEX "IDX_oauth_authorization_codes_expires_at"`);
    await queryRunner.query(`DROP TABLE "oauth_refresh_tokens"`);
    await queryRunner.query(`DROP TABLE "oauth_pending_authorizations"`);
    await queryRunner.query(`DROP TABLE "oauth_authorization_codes"`);
    await queryRunner.query(`DROP TABLE "oauth_clients"`);
  }
}
