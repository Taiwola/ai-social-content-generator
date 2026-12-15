
import { Test, TestingModule } from '@nestjs/testing';
import { GoogleTokenEncryptionService } from './google-token-encryption.service';

describe('GoogleTokenEncryptionService', () => {
    let encryptionService: GoogleTokenEncryptionService;
    let originalEncryptionKey: string | undefined;

    beforeEach(async () => {
        originalEncryptionKey = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;
        process.env.GOOGLE_TOKEN_ENCRYPTION_KEY =
            '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

        const module: TestingModule = await Test.createTestingModule({
            providers: [GoogleTokenEncryptionService],
        }).compile();

        encryptionService = module.get<GoogleTokenEncryptionService>(
            GoogleTokenEncryptionService,
        );
    });

    afterEach(() => {
        if (originalEncryptionKey === undefined) {
            delete process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;
        } else {
            process.env.GOOGLE_TOKEN_ENCRYPTION_KEY = originalEncryptionKey;
        }
    });

    it('should encrypt and decrypt a token successfully', () => {
        const originalToken = 'secret-token';

        const encrypted = encryptionService.encrypt(originalToken);
        const decrypted = encryptionService.decrypt(encrypted);

        expect(encrypted).not.toBe(originalToken);
        expect(decrypted).toBe(originalToken);
    });

    it('should produce different ciphertexts when encrypting the same token', () => {
        const token = 'secret-token';

        const firstEncryption = encryptionService.encrypt(token);
        const secondEncryption = encryptionService.encrypt(token);

        expect(firstEncryption).not.toBe(secondEncryption);
        expect(encryptionService.decrypt(firstEncryption)).toBe(token);
        expect(encryptionService.decrypt(secondEncryption)).toBe(token);
    });

    it('should encrypt and decrypt Unicode token values', () => {
        const token = '秘密-token-🔐';

        const encrypted = encryptionService.encrypt(token);

        expect(encryptionService.decrypt(encrypted)).toBe(token);
    });

    it('should reject ciphertext encrypted with a different key', () => {
        const encrypted = encryptionService.encrypt('secret-token');

        process.env.GOOGLE_TOKEN_ENCRYPTION_KEY =
            'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';

        const serviceWithDifferentKey = new GoogleTokenEncryptionService();

        expect(() => serviceWithDifferentKey.decrypt(encrypted)).toThrow(
            'Unable to decrypt Google token',
        );
    });

    it('should reject tampered encrypted data', () => {
        const encrypted = encryptionService.encrypt('secret-token');

        const tampered = encrypted.replace(
            /.$/,
            encrypted.endsWith('a') ? 'b' : 'a',
        );

        expect(() => encryptionService.decrypt(tampered)).toThrow(
            'Unable to decrypt Google token',
        );
    });


    it('should reject a missing encryption key', async () => {
        delete process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;

        expect(() => new GoogleTokenEncryptionService()).toThrow(
            'Invalid Google token encryption key',
        );
    });

    it('should reject an invalid encryption key', () => {
        process.env.GOOGLE_TOKEN_ENCRYPTION_KEY = 'invalid-key';

        expect(() => new GoogleTokenEncryptionService()).toThrow(
            'Invalid Google token encryption key',
        );
    });

    it('should reject an invalid IV length', () => {
        expect(() =>
            encryptionService.decrypt(
                'abcd:' + 'a'.repeat(32) + ':aabb',
            ),
        ).toThrow('Unable to decrypt Google token');
    });

    it('should reject an invalid authentication tag length', () => {
        expect(() =>
            encryptionService.decrypt(
                'a'.repeat(24) + ':abcd:aabb',
            ),
        ).toThrow('Unable to decrypt Google token');
    });

    it('should reject malformed hexadecimal data', () => {
        expect(() =>
            encryptionService.decrypt(
                'z'.repeat(24) + ':' + 'a'.repeat(32) + ':aabb',
            ),
        ).toThrow('Unable to decrypt Google token');
    });

    it('should reject extra encrypted token components', () => {
        expect(() =>
            encryptionService.decrypt(
                'a'.repeat(24) + ':' + 'a'.repeat(32) + ':aabb:extra',
            ),
        ).toThrow('Unable to decrypt Google token');
    });
});
