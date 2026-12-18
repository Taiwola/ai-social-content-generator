import { MigrationInterface, QueryRunner } from "typeorm";

export class AccessTokenFamily1797598845000 implements MigrationInterface {
    name = 'AccessTokenFamily1797598845000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "access_tokens" ADD "family_id" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "access_tokens" DROP COLUMN "family_id"`);
    }

}
