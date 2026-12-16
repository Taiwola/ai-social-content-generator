
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  FindOptionsWhere,
  Repository,
} from 'typeorm';
import { User } from './entities/user.entity';
import { IUserQuery } from './interface/query-filter';
import { CreateUserDto } from './dto/create-user.dto';

@Injectable()
export class UsersService implements IService<User> {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) { }

  async create(
    data: CreateUserDto,
    manager?: EntityManager,
  ): Promise<User> {
    const repo = manager
      ? manager.getRepository<User>(User)
      : this.userRepository;

    const { password, ...userData } = data;

    const user = repo.create({
      ...userData,
      passwordHash: password,
    });

    await repo.save(user);

    return user;
  }


  async find({
    page = 1,
    limit = 20,
    search,
    orderBy = 'desc',
    sortBy = 'createdAt',
  }: IUserQuery = {}): Promise<[User[], number]> {
    const query = this.userRepository.createQueryBuilder('user');

    if (search) {
      query.where(
        `(
        user.firstName ILIKE :search
        OR user.lastName ILIKE :search
        OR user.email ILIKE :search
      )`,
        { search: `%${search}%` },
      );
    }

    const sortColumns = {
      createdAt: 'user.createdAt',
      firstName: 'user.firstName',
      lastName: 'user.lastName',
      email: 'user.email',
    } as const;

    const sortColumn = sortColumns[sortBy] ?? sortColumns.createdAt;
    const direction = orderBy.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const pageNum = Math.max(1, Number(page) || 1);
    const take = Math.max(1, Math.min(100, Number(limit) || 20));

    query
      .orderBy(sortColumn, direction)
      .skip((pageNum - 1) * take)
      .take(take);

    return query.getManyAndCount();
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

  async findByEmailWithPassword(email: string): Promise<User | null> {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();
  }
}
