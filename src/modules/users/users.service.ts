
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  FindOptionsWhere,
  Repository,
} from 'typeorm';
import { User } from './entities/user.entity';

@Injectable()
export class UsersService implements IService<User> {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async create(
    data: unknown,
    manager?: EntityManager,
  ): Promise<User> {
    const repo = manager
      ? manager.getRepository<User>(User)
      : this.userRepository;

    const user = repo.create(data as Partial<User>);

    await repo.save(user);

    return user;
  }

  async find(
    data?: unknown,
  ): Promise<[User[], number]> {
    return this.userRepository.findAndCount();
  }

  findById(id: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id },
    });
  }

  findOne(
    filter: FindOptionsWhere<User>,
  ): Promise<User | null> {
    return this.userRepository.findOne({
      where: filter,
    });
  }

  exists(
    filter: FindOptionsWhere<User>,
  ): Promise<boolean> {
    return this.userRepository.exists({
      where: filter,
    });
  }

  async update(
    entity: User,
    data: unknown,
    manager?: EntityManager,
  ): Promise<User> {
    const repo = manager
      ? manager.getRepository<User>(User)
      : this.userRepository;

    const updatedUser = repo.merge(
      entity,
      data as Partial<User>,
    );

    await repo.save(updatedUser);

    return updatedUser;
  }

  async remove(
    filter: FindOptionsWhere<User>,
  ): Promise<number> {
    const result = await this.userRepository.delete(filter);

    return result.affected || 0;
  }
}
