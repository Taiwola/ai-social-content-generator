
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('access_tokens')
export class AccessToken {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  token_hash!: string;

  @Column({nullable: true})
  family_id!: string;

  @Column()
  client_id!: string;

  @Column()
  user_id!: string;

  @Column('text', { array: true })
  scope!: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  issued_at!: Date;

  @Column({ type: 'timestamptz' })
  expires_at!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  revoked_at?: Date | null;
}
