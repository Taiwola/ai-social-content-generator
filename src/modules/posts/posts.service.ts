import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, FindOptionsWhere, Repository } from 'typeorm';
import { Post } from './entities/post.entity';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';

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

    find(
        filter: FindOptionsWhere<Post>,
    ): Promise<[Post[], number]> {
        return this.postRepository.findAndCount({
            where: filter,
            order: {
                createdAt: 'DESC',
            },
        });
    }

    findById(id: string): Promise<Post | null> {
        return this.postRepository.findOne({
            where: { id },
        });
    }


    findOne(
        filter: FindOptionsWhere<Post>,
    ): Promise<Post | null> {
        return this.postRepository.findOne({
            where: filter,
        });
    }

    exists(filter: unknown): Promise<boolean> {
        throw new Error('Method not implemented.');
    }

    async update(
        entity: Post,
        data: UpdatePostDto,
        manager?: EntityManager,
    ): Promise<Post | null> {
        const repo = manager
            ? manager.getRepository<Post>(Post)
            : this.postRepository;

        const updatedPost = repo.merge(entity, {
            title: data.title,
            content: data.content,
        });
        return repo.save(updatedPost);
    }

    async remove(
        filter: FindOptionsWhere<Post>,
    ): Promise<number> {
        const result = await this.postRepository.delete(filter);

        return result.affected ?? 0;
    }
    
}