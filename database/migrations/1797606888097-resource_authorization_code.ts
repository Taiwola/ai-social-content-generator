import { MigrationInterface, QueryRunner } from "typeorm";

export class ResourceAuthorizationCode1797606888097 implements MigrationInterface {
    name = 'ResourceAuthorizationCode1797606888097'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "oauth_authorization_codes" ADD "resource" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "oauth_authorization_codes" DROP COLUMN "resource"`);
    }

}
