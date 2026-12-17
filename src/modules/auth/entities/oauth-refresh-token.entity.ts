import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('oauth_refresh_tokens')
export class OAuthRefreshToken {
  @PrimaryColumn('uuid')
  id!: string;

  @Column()
  family_id!: string;

  @Column({ unique: true })
  token_hash!: string;

  @Column()
  client_id!: string;

  @Column()
  user_id!: string;

  @Column('text', { array: true })
  scope!: string[];

  @Column({ type: 'timestamptz' })
  created_at!: Date;

  @Column({ type: 'timestamptz' })
  expires_at!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  revoked_at?: Date;

  @Column({ nullable: true })
  replaced_by?: string;
}
