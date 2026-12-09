'use client';

import React from 'react';
import { Printer } from '@/lib/types';
import { PrinterFormModal } from './PrinterFormModal';

interface EditPrinterModalProps {
    isOpen: boolean;
    printer: Printer | null;
    onClose: () => void;
    onUpdated: () => void;
}

export function EditPrinterModal({ isOpen, printer, onClose, onUpdated }: EditPrinterModalProps) {
    return (
        <PrinterFormModal
            mode="edit"
            isOpen={isOpen}
            printer={printer}
            onClose={onClose}
            onSuccess={onUpdated}
        />
    );
}
