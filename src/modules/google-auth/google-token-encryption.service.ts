import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

@Injectable()
export class GoogleTokenEncryptionService {
    private readonly algorithm = 'aes-256-gcm';
    private readonly key: Buffer;

    constructor() {
        const encryptionKey = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;

        if (!encryptionKey || !/^[0-9a-fA-F]{64}$/.test(encryptionKey)) {
            throw new InternalServerErrorException(
                'Invalid Google token encryption key',
            );
        }

        this.key = Buffer.from(encryptionKey, 'hex');
    }

    encrypt(value: string): string {
        const iv = randomBytes(12);
        const cipher = createCipheriv(this.algorithm, this.key, iv);

        const encrypted = Buffer.concat([
            cipher.update(value, 'utf8'),
            cipher.final(),
        ]);

        const authTag = cipher.getAuthTag();

        return [
            iv.toString('hex'),
            authTag.toString('hex'),
            encrypted.toString('hex'),
        ].join(':');
    }

    decrypt(value: string): string {
        try {
            const parts = value.split(':');

            if (parts.length !== 3) {
                throw new Error('Invalid encrypted token format');
            }

            const [ivHex, authTagHex, encryptedHex] = parts;

            const isValidHex = (input: string) =>
                /^[0-9a-f]+$/i.test(input);

            if (
                !isValidHex(ivHex) ||
                !isValidHex(authTagHex) ||
                !isValidHex(encryptedHex) ||
                ivHex.length !== 24 ||
                authTagHex.length !== 32 ||
                encryptedHex.length === 0 ||
                encryptedHex.length % 2 !== 0
            ) {
                throw new Error('Invalid encrypted token format');
            }

            const decipher = createDecipheriv(
                this.algorithm,
                this.key,
                Buffer.from(ivHex, 'hex'),
            );

            decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

            const decrypted = Buffer.concat([
                decipher.update(Buffer.from(encryptedHex, 'hex')),
                decipher.final(),
            ]);

            return decrypted.toString('utf8');
        } catch {
            throw new InternalServerErrorException(
                'Unable to decrypt Google token',
            );
        }
    }
}