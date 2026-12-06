import { CreateOAuthClientValidationPipe } from './create-oauth-client-validation.pipe';

describe('CreateOAuthClientValidationPipe', () => {
  const pipe = new CreateOAuthClientValidationPipe();

  it('accepts a valid OAuth client DTO', async () => {
    const body = {
      client_name: 'Example',
      client_type: 'public',
      redirect_uris: ['https://example.com/callback'],
      allowed_scopes: ['read'],
    };

    await expect(pipe.transform(body)).resolves.toMatchObject(body);
  });

  it('rejects an invalid client type', async () => {
    await expect(
      pipe.transform({
        client_name: 'Example',
        client_type: 'unsupported',
        redirect_uris: ['https://example.com/callback'],
        allowed_scopes: ['read'],
      }),
    ).rejects.toThrow();
  });
});
