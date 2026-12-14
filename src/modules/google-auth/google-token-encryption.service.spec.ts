
import { Test, TestingModule } from '@nestjs/testing';
import { GoogleTokenEncryptionService } from './google-token-encryption.service';

describe('GoogleTokenEncryptionService', () => {
    let encryptionService: GoogleTokenEncryptionService;

    beforeEach(async () => {
        process.env.GOOGLE_TOKEN_ENCRYPTION_KEY =
            '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

        const module: TestingModule = await Test.createTestingModule({
            providers: [GoogleTokenEncryptionService],
        }).compile();

        encryptionService = module.get<GoogleTokenEncryptionService>(
            GoogleTokenEncryptionService,
        );
    });

    afterAll(() => {
        delete process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;
    });

    it('should encrypt and decrypt a token successfully', () => {
        const originalToken = 'secret-token';

        const encrypted = encryptionService.encrypt(originalToken);
        const decrypted = encryptionService.decrypt(encrypted);

        expect(encrypted).not.toBe(originalToken);
        expect(decrypted).toBe(originalToken);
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
});
