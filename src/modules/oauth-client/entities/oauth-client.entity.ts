import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('oauth_clients')
export class OAuthClient {
  @PrimaryColumn()
  client_id!: string;

  @Column()
  client_name!: string;

  @Column()
  client_type!: 'public' | 'confidential';

  @Column('text', { array: true })
  redirect_uris!: string[];

  @Column('text', { array: true })
  allowed_scopes!: string[];

  @Column({ default: true })
  is_active!: boolean;
}