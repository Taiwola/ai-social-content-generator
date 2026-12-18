import { MigrationInterface, QueryRunner } from "typeorm";

export class ResourcePendingAuthorization1797606011250 implements MigrationInterface {
    name = 'ResourcePendingAuthorization1797606011250'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "oauth_pending_authorizations" ADD "resource" character varying`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "oauth_pending_authorizations" DROP COLUMN "resource"`);
    }

}
