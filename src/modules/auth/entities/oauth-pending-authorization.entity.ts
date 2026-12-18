import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('oauth_pending_authorizations')
export class OAuthPendingAuthorization {
  @PrimaryColumn('uuid')
  id!: string;

  @Column()
  user_id!: string;

  @Column()
  client_id!: string;

  @Column()
  redirect_uri!: string;

  @Column('text', { array: true })
  scope!: string[];

  @Column()
  state!: string;

  @Column({nullable: true})
  resource!: string;

  @Column()
  code_challenge!: string;

  @Column()
  code_challenge_method!: 'S256';

  @Column({ type: 'timestamptz' })
  created_at!: Date;

  @Column({ type: 'timestamptz' })
  expires_at!: Date;

  @Column()
  status!: 'pending' | 'approved' | 'denied';

  @Column({ type: 'timestamptz', nullable: true })
  decided_at!: Date | null;
}
