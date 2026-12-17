import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Post } from './entities/post.entity';
import { CreatePostDto } from './dto/create-post.dto';

@Injectable()
export class PostsService implements IService<Post> {
    constructor(
        @InjectRepository(Post)
        private readonly postRepository: Repository<Post>,
    ) { }

    async create(
        data: CreatePostDto,
        manager?: EntityManager,
    ): Promise<Post> {
        const repo = manager
            ? manager.getRepository<Post>(Post)
            : this.postRepository;

        const post = repo.create(data as Partial<Post>);

        await repo.save(post);

        return post;
    }

    find(filter: unknown): Promise<[Post[], number]> {
        throw new Error('Method not implemented.');
    }
    findById(id: string): Promise<Post | null> {
        throw new Error('Method not implemented.');
    }
    findOne(filter: unknown): Promise<Post | null> {
        throw new Error('Method not implemented.');
    }
    exists(filter: unknown): Promise<boolean> {
        throw new Error('Method not implemented.');
    }
    update(entity: Post, data: unknown): Promise<Post | null> {
        throw new Error('Method not implemented.');
    }
    remove(filter: unknown): Promise<number> {
        throw new Error('Method not implemented.');
    }
}