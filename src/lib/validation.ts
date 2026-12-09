const IPV4_REGEX =
    /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;

export function isValidIPv4(ip: string | null | undefined): boolean {
    if (!ip) return false;
    return IPV4_REGEX.test(ip.trim());
}
