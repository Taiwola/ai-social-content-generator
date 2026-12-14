import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateGoogleAccounts1797242184011 implements MigrationInterface {
    name = 'CreateGoogleAccounts1797242184011'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "google_accounts" ("userId" character varying NOT NULL, "googleAccountId" character varying NOT NULL, "email" character varying NOT NULL, "accessToken" text NOT NULL, "refreshToken" text, "expiresAt" TIMESTAMP, "scopes" text array NOT NULL DEFAULT '{}', CONSTRAINT "UQ_d07e004be2882018e776f3a565d" UNIQUE ("googleAccountId"), CONSTRAINT "PK_9c9c99df27fbf1cdad3715a2f6e" PRIMARY KEY ("userId"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "google_accounts"`);
    }

}
