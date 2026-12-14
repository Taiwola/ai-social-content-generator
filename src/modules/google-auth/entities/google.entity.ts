import {
    Entity,
    PrimaryColumn,
    Column,
} from 'typeorm';


export interface GoogleAccount {
    userId: string;
    googleAccountId: string;
    email: string;
    accessToken: string;
    refreshToken: string | null;
    expiresAt: Date | null;
    scopes: string[];
}


@Entity('google_accounts')
export class GoogleAccountEntity implements GoogleAccount {
    @PrimaryColumn({ type: 'varchar' })
    userId!: string;

    @Column({ type: 'varchar', unique: true })
    googleAccountId!: string;

    @Column({ type: 'varchar' })
    email!: string;

    @Column({ type: 'text' })
    accessToken!: string;

    @Column({ type: 'text', nullable: true })
    refreshToken!: string | null;

    @Column({ type: 'timestamp', nullable: true })
    expiresAt!: Date | null;

    @Column({ type: 'text', array: true, default: () => "'{}'" })
    scopes!: string[];
}





