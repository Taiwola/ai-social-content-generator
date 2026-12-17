import { MigrationInterface, QueryRunner } from "typeorm";

export class PostDb1797513871198 implements MigrationInterface {
    name = 'PostDb1797513871198'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_oauth_refresh_tokens_family_id"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_oauth_pending_authorizations_user_id"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_oauth_authorization_codes_expires_at"`);
        await queryRunner.query(`CREATE TABLE "posts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "title" character varying NOT NULL, "content" text NOT NULL, "user_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_2829ac61eff60fcec60d7274b9e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "posts" ADD CONSTRAINT "FK_c4f9a7bd77b489e711277ee5986" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "posts" DROP CONSTRAINT "FK_c4f9a7bd77b489e711277ee5986"`);
        await queryRunner.query(`DROP TABLE "posts"`);
        await queryRunner.query(`CREATE INDEX "IDX_oauth_authorization_codes_expires_at" ON "oauth_authorization_codes" ("expires_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_oauth_pending_authorizations_user_id" ON "oauth_pending_authorizations" ("user_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_oauth_refresh_tokens_family_id" ON "oauth_refresh_tokens" ("family_id") `);
    }

}
