import {
    Equals,
    IsEmail,
    IsIn,
    IsNotEmpty,
    IsOptional,
    IsString,
    Matches,
    MaxLength,
    MinLength,
    ValidateIf,
} from 'class-validator';

export class CreateAuthDto { }

export class CreateAuthorizationCodeDto {
    @IsNotEmpty()
    @IsString()
    client_id!: string;
    @IsNotEmpty()
    @IsString()
    user_id!: string;
    @IsNotEmpty()
    @IsString()
    code_challenge!: string;
    @IsNotEmpty()
    @IsString()
    code_challenge_method!: string;
}

export class RedeemAuthorizationCodeDto {
    @IsNotEmpty()
    @IsString()
    code!: string;
    @IsNotEmpty()
    @IsString()
    code_verifier!: string;
}


export class AuthorizationRequestDto {
    @IsNotEmpty()
    @IsString()
    @Equals('code')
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
    @Matches(/^[A-Za-z0-9_-]{43}$/)
    code_challenge!: string;
    @IsNotEmpty()
    @IsString()
    @Equals('S256')
    code_challenge_method!: string;
}


export class LoginDto {
    @IsEmail()
    @IsNotEmpty()
    email!: string;

    @IsString()
    @IsNotEmpty()
    @MinLength(8)
    @MaxLength(128)
    password!: string;
}


export class RevokeAccessTokenDto {
    @IsNotEmpty()
    @IsString()
    access_token!: string;
    @IsNotEmpty()
    @IsString()
    client_id!: string;
}

export class RevokeRefreshTokenDto {
    @IsNotEmpty()
    @IsString()
    refresh_token!: string;
    @IsNotEmpty()
    @IsString()
    client_id!: string;
}


export class ConsentDecisionDto {
    @IsNotEmpty()
    @IsString()
    @IsIn(['approve', 'deny'])
    decision!: 'approve' | 'deny';
}

export class TokenRequestDto {
    @IsIn(['authorization_code', 'refresh_token'])
    @IsNotEmpty()
    @IsString()
    grant_type!: 'authorization_code' | 'refresh_token';

    @ValidateIf((request: TokenRequestDto) => request.grant_type === 'authorization_code')
    @IsNotEmpty()
    @IsString()
    code?: string;

    @ValidateIf((request: TokenRequestDto) => request.grant_type === 'authorization_code')
    @IsNotEmpty()
    @IsString()
    redirect_uri?: string;

    @IsNotEmpty()
    @IsString()
    client_id!: string;

    @ValidateIf((request: TokenRequestDto) => request.grant_type === 'authorization_code')
    @IsNotEmpty()
    @IsString()
    code_verifier?: string;

    @ValidateIf((request: TokenRequestDto) => request.grant_type === 'refresh_token')
    @IsNotEmpty()
    @IsString()
    refresh_token?: string;
}


export class RevokeTokenDto {
    @IsNotEmpty()
    @IsString()
    token!: string;

    @IsOptional()
    @IsString()
    @IsIn(['access_token', 'refresh_token'])
    token_type_hint?: 'access_token' | 'refresh_token';

    @IsNotEmpty()
    @IsString()
    client_id!: string;
}