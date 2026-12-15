import { Test, TestingModule } from '@nestjs/testing';
import { RedisService } from './redis.service';
import { REDIS_CLIENT } from './redis.constants';

describe('RedisService', () => {
    let service: RedisService;

    const redisMock = {
        set: jest.fn(),
        get: jest.fn(),
        del: jest.fn(),
        exists: jest.fn(),
        eval: jest.fn()
    };

    beforeEach(async () => {
        jest.clearAllMocks();

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                RedisService,
                {
                    provide: REDIS_CLIENT,
                    useValue: redisMock,
                },
            ],
        }).compile();

        service = module.get<RedisService>(RedisService);
    });


    it('should store a value without TTL', async () => {
        redisMock.set.mockResolvedValue('OK');

        const result = await service.set('test:key', 'test-value');

        expect(redisMock.set).toHaveBeenCalledWith(
            'test:key',
            'test-value',
        );
        expect(result).toBe('OK');
    });

    it('should store a value with TTL', async () => {
        redisMock.set.mockResolvedValue('OK');

        const result = await service.set('test:key', 'test-value', 600);

        expect(redisMock.set).toHaveBeenCalledWith(
            'test:key',
            'test-value',
            'EX',
            600,
        );
        expect(result).toBe('OK');
    });

    it('should retrieve a stored value', async () => {
        redisMock.get.mockResolvedValue('test-value');

        const result = await service.get('test:key');

        expect(redisMock.get).toHaveBeenCalledWith('test:key');
        expect(result).toBe('test-value');
    });

    it('should return null when a key does not exist', async () => {
        redisMock.get.mockResolvedValue(null);

        const result = await service.get('missing:key');

        expect(result).toBeNull();
    });

    it('should delete a key', async () => {
        redisMock.del.mockResolvedValue(1);

        const result = await service.delete('test:key');

        expect(redisMock.del).toHaveBeenCalledWith('test:key');
        expect(result).toBe(1);
    });

    it('should return zero when deleting a missing key', async () => {
        redisMock.del.mockResolvedValue(0);

        const result = await service.delete('missing:key');

        expect(result).toBe(0);
    });

    it('should return true when a key exists', async () => {
        redisMock.exists.mockResolvedValue(1);

        const result = await service.exists('test:key');

        expect(redisMock.exists).toHaveBeenCalledWith('test:key');
        expect(result).toBe(true);
    });

    it('should return false when a key does not exist', async () => {
        redisMock.exists.mockResolvedValue(0);

        const result = await service.exists('missing:key');

        expect(result).toBe(false);
    });


    it('should retrieve and delete an existing key atomically', async () => {
        redisMock.eval.mockResolvedValue('test-value');

        const result = await service.getAndDelete('test:key');

        expect(redisMock.eval).toHaveBeenCalledWith(
            expect.any(String),
            1,
            'test:key',
        );
        expect(result).toBe('test-value');
    });

    it('should return null when retrieving and deleting a missing key', async () => {
        redisMock.eval.mockResolvedValue(null);

        const result = await service.getAndDelete('missing:key');

        expect(result).toBeNull();
    });

});