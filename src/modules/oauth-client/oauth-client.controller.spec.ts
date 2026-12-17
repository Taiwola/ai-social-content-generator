import { Test, TestingModule } from '@nestjs/testing';
import { OAuthClientController } from './oauth-client.controller';
import { OAuthClientService } from './oauth-client.service';

describe('OAuthClientController', () => {
  let controller: OAuthClientController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OAuthClientController],
      providers: [
        {
          provide: OAuthClientService,
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<OAuthClientController>(OAuthClientController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
