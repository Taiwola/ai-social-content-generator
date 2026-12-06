import { BadRequestException, PipeTransform } from '@nestjs/common';
import { validate } from 'class-validator';
import { CreateOAuthClientDto } from '../dto/create-oauth-client.dto';

export class CreateOAuthClientValidationPipe
  implements PipeTransform<unknown, Promise<CreateOAuthClientDto>>
{
  async transform(value: unknown): Promise<CreateOAuthClientDto> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new BadRequestException('OAuth client body must be an object');
    }

    const dto = Object.assign(new CreateOAuthClientDto(), value);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    if (errors.length > 0) {
      throw new BadRequestException(errors);
    }

    return dto;
  }
}
