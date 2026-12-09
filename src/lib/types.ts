export type SupplyType = 'toner' | 'waste' | 'other';

export interface Supply {
    printer_id: number;
    color: string;
    level: number;
    max_capacity: number;
    is_binary?: number; // 0 或 1，表示是否为二元状态（正常/耗尽）
    supply_type?: SupplyType;
}

export interface Printer {
    id: number;
    name: string;
    brand: string;
    model: string;
    ip: string;
    location: string;
    consumable_model?: string;
    driver_url?: string;
    display_order?: number;
    added_at?: string;
    status: string;
    is_online: number;
    last_updated: string | null;
    last_replaced_at?: string | null;
    sys_descr?: string | null;
    supplies: Supply[];
}
