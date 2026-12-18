import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('oauth_authorization_codes')
export class OAuthAuthorizationCode {
  @PrimaryColumn('uuid')
  id!: string;

  @Column({ unique: true })
  code_hash!: string;

  @Column()
  client_id!: string;

  @Column()
  user_id!: string;

  @Column()
  code_challenge!: string;

  @Column()
  code_challenge_method!: 'S256';

  @Column()
  redirect_uri!: string;

  @Column({nullable: true})
  resource!: string;

  @Column('text', { array: true })
  scope!: string[];

  @Column({ type: 'timestamptz' })
  expires_at!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  used_at!: Date | null;
}
