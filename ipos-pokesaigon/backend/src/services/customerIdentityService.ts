interface UserInfoResponse {
	phone_number?: unknown;
	phone_number_verified?: unknown;
}

export class CustomerPhoneUnavailableError extends Error {
	constructor() {
		super("Tài khoản khách hàng chưa xác minh số điện thoại qua Cognito.");
		this.name = "CustomerPhoneUnavailableError";
	}
}

export class CustomerIdentityUnavailableError extends Error {
	constructor() {
		super("Không thể xác minh số điện thoại khách hàng với Cognito.");
		this.name = "CustomerIdentityUnavailableError";
	}
}

export async function getVerifiedCustomerPhone(
	accessToken: string | null,
	domain = process.env.CUSTOMER_COGNITO_DOMAIN,
	fetcher: typeof fetch = fetch,
): Promise<string> {
	if (!accessToken) throw new CustomerPhoneUnavailableError();
	if (!domain) throw new CustomerIdentityUnavailableError();

	let userInfoUrl: URL;
	try {
		userInfoUrl = new URL("/oauth2/userInfo", domain);
	} catch {
		throw new CustomerIdentityUnavailableError();
	}
	if (userInfoUrl.protocol !== "https:") throw new CustomerIdentityUnavailableError();

	let response: Response;
	try {
		response = await fetcher(userInfoUrl, {
			headers: { Authorization: `Bearer ${accessToken}` },
		});
	} catch {
		throw new CustomerIdentityUnavailableError();
	}
	if (!response.ok) throw new CustomerIdentityUnavailableError();

	let userInfo: UserInfoResponse;
	try {
		userInfo = await response.json() as UserInfoResponse;
	} catch {
		throw new CustomerIdentityUnavailableError();
	}
	if (
		typeof userInfo.phone_number !== "string" ||
		userInfo.phone_number_verified !== true
	) {
		throw new CustomerPhoneUnavailableError();
	}
	return userInfo.phone_number;
}
