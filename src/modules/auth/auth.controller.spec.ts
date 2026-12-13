import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { BadRequestException, INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';

describe('AuthController', () => {
  let controller: AuthController;
  let app: INestApplication;
  let revokeRefreshToken: jest.Mock;

  beforeEach(async () => {
    revokeRefreshToken = jest.fn().mockResolvedValue(undefined);

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: {
            revokeRefreshToken,
          },
        },
      ],
    }).compile();

    app = module.createNestApplication();

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('should revoke a refresh token and return HTTP 200', async () => {
    await request(app.getHttpServer())
      .post('/auth/oauth/revoke-refresh')
      .send({
        refresh_token: 'raw-refresh-token',
        client_id: 'client-123',
      })
      .expect(200);

    expect(revokeRefreshToken).toHaveBeenCalledWith(
      'raw-refresh-token',
      'client-123',
    );
  });

  it('should reject a request with a missing refresh token', async () => {
    await request(app.getHttpServer())
      .post('/auth/oauth/revoke-refresh')
      .send({
        client_id: 'client-123',
      })
      .expect(400);

    expect(revokeRefreshToken).not.toHaveBeenCalled();
  });

  it('should reject a request with a missing client ID', async () => {
    await request(app.getHttpServer())
      .post('/auth/oauth/revoke-refresh')
      .send({
        refresh_token: 'raw-refresh-token',
      })
      .expect(400);

    expect(revokeRefreshToken).not.toHaveBeenCalled();
  });

  it('should reject a request containing an unexpected property', async () => {
    await request(app.getHttpServer())
      .post('/auth/oauth/revoke-refresh')
      .send({
        refresh_token: 'raw-refresh-token',
        client_id: 'client-123',
        user_id: 'unexpected-user',
      })
      .expect(400);

    expect(revokeRefreshToken).not.toHaveBeenCalled();
  });

  it('should propagate errors from the auth service', async () => {
    revokeRefreshToken.mockRejectedValueOnce(
      new BadRequestException('Invalid or inactive client'),
    );

    await request(app.getHttpServer())
      .post('/auth/oauth/revoke-refresh')
      .send({
        refresh_token: 'raw-refresh-token',
        client_id: 'client-123',
      })
      .expect(400);

    expect(revokeRefreshToken).toHaveBeenCalledWith(
      'raw-refresh-token',
      'client-123',
    );
  });

});
