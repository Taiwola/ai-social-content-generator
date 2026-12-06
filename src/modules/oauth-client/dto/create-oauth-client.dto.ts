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


export class AuthorizationRequestDto {
    @IsNotEmpty()
    @IsString()
    response_type!: string;
    @IsNotEmpty()
    @IsString()
    client_id!: string;
    @IsNotEmpty()
    @IsString()
    redirect_uri!: string;
    @IsNotEmpty()
    @IsString()
    scope!: string;
    @IsNotEmpty()
    @IsString()
    state!: string;
    @IsNotEmpty()
    @IsString()
    code_challenge!: string;
    @IsNotEmpty()
    @IsString()
    code_challenge_method!: string;
}