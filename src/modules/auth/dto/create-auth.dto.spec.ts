import { validate } from 'class-validator';
import { TokenRequestDto } from './create-auth.dto';

describe('TokenRequestDto', () => {
  it('accepts authorization-code requests without refresh-token fields', async () => {
    const request = Object.assign(new TokenRequestDto(), {
      grant_type: 'authorization_code',
      code: 'authorization-code',
      redirect_uri: 'https://client.example/callback',
      client_id: 'client-123',
      code_verifier: 'verifier',
    });

    await expect(validate(request)).resolves.toHaveLength(0);
  });

  it('requires code, redirect URI, and verifier for authorization-code requests', async () => {
    const request = Object.assign(new TokenRequestDto(), {
      grant_type: 'authorization_code',
      client_id: 'client-123',
    });

    const errors = await validate(request);

    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['code', 'redirect_uri', 'code_verifier']),
    );
  });

  it('accepts refresh-token requests without authorization-code fields', async () => {
    const request = Object.assign(new TokenRequestDto(), {
      grant_type: 'refresh_token',
      client_id: 'client-123',
      refresh_token: 'refresh-token-value',
    });

    await expect(validate(request)).resolves.toHaveLength(0);
  });

  it('requires a refresh token for refresh-token requests', async () => {
    const request = Object.assign(new TokenRequestDto(), {
      grant_type: 'refresh_token',
      client_id: 'client-123',
    });

    const errors = await validate(request);

    expect(errors.map((error) => error.property)).toContain('refresh_token');
  });
});
