import {
    ArrayNotEmpty,
    IsArray,
    IsIn,
    IsNotEmpty,
    IsString,
} from 'class-validator';

export class CreateOAuthClientDto {
    @IsNotEmpty()
    @IsString()
    client_name!: string;

    @IsIn(['public', 'confidential'])
    client_type!: 'public' | 'confidential';

    @IsArray()
    @ArrayNotEmpty()
    @IsString({ each: true })
    @IsNotEmpty({ each: true })
    redirect_uris!: string[];

    @IsArray()
    @ArrayNotEmpty()
    @IsString({ each: true })
    @IsNotEmpty({ each: true })
    allowed_scopes!: string[];
}
