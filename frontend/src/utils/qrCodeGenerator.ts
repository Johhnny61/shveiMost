/**
 * Утилита для генерации QR кодов для банков Кыргызстана
 * Финальная версия с правильной ссылкой M-Bank (меняется только TAG 54)
 */

/**
 * Генерирует ссылку M-Bank (только заменяем сумму в тыйын — тег 54)
 *
 * Пример итогового формата:
 * https://app.mbank.kg/qr/#00020101021132500012c2c.mbank.kg0102021012996550997709120211130211520499995303417
 * 5406 200000 6304a0ed
 */
export const generateMbankLink = (amount: number): string => {
    const prefix =
        "https://app.mbank.kg/qr/#00020101021132500012c2c.mbank.kg0102021012996550997709120211130211520499995303417";

    // CRC от M-Bank — фиксированная
    const suffix = "6304a0ed";

    // Нормализация суммы
    if (amount === undefined || amount === null || amount === "") {
        throw new Error("Amount is required");
    }

    const amountStr = String(amount).trim().replace(",", ".");
    const value = Number(amountStr);
    if (!isFinite(value)) {
        throw new Error("Invalid amount");
    }

    // Переводим в тыйын
    const tyiyn = Math.round(value * 100);
    const tyiynStr = String(tyiyn);

    // Длина суммы (2 цифры)
    const lengthStr = String(tyiynStr.length).padStart(2, "0");

    // TAG 54: длина + сумма в тыйын
    const amountSegment = `54${lengthStr}${tyiynStr}`;

    return `${prefix}${amountSegment}${suffix}`;
};

/**
 * Bakai Bank — ссылка постоянная
 */
export const generateBakaiLink = (): string => {
    return "https://bakai.app/#00020101021132460011qr.bakai.kg010131016124207010974127513021233120008BAKAIAPP5204653853034175912Zhediger%20ZH.6304D972";
};

/**
 * Универсальный QR bank → EMVCo
 */
export const generateUniversalQR = (
    amount: number,
    recipientName: string = "ShveiMost",
    phone: string = "+996700123456"
): string => {
    const tyiynAmountStr = String(Math.round(amount * 100));

    const qrData = [
        "https://app.mbank.kg/qr/#",
        "00020101021132500012c2c.mbank.kg010202101299655099770912021113021152049999530341754",
        tyiynAmountStr.length.toString().padStart(2, '0'), tyiynAmountStr,
        "6304a0ed"
    ].join("");

    return qrData;
};

/**
 * Генерирует DataURL QR-кода
 */
export const generateQRCodeDataURL = async (qrText: string): Promise<string> => {
    try {
        const apiUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(qrText)}`;
        const response = await fetch(apiUrl);
        const blob = await response.blob();

        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    } catch (error) {
        console.error("Ошибка генерации QR:", error);
        return "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    }
};

/**
 * Интерфейс для банка
 */
export interface SupportedBank {
    id: string;
    name: string;
    logo: string;
    color: string;
    generateQR: (amount?: number) => {
        type: 'link' | 'qr';
        data: string;
    };
}

/**
 * Список поддерживаемых банков для UI
 */
export const SUPPORTED_BANKS: SupportedBank[] = [
    {
        id: "mbank",
        name: "M-Bank",
        logo: "🏦",
        color: "#e53e3e",
        generateQR: (amount: number = 0) => ({
            type: "link",
            data: generateMbankLink(amount)
        }),
    },
    {
        id: "bakai",
        name: "Bakai Bank",
        logo: "🟣",
        color: "#9f7aea",
        generateQR: () => ({
            type: "link",
            data: generateBakaiLink()
        }),
    },
    {
        id: "universal",
        name: "Другой банк",
        logo: "📱",
        color: "#718096",
        generateQR: (amount: number = 0) => ({
            type: "qr",
            data: generateUniversalQR(amount)
        }),
    }
];

