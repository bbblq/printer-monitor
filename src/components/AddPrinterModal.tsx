'use client';

import React from 'react';
import { PrinterFormModal } from './PrinterFormModal';

interface AddPrinterModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAdd: () => void;
}

export function AddPrinterModal({ isOpen, onClose, onAdd }: AddPrinterModalProps) {
    return (
        <PrinterFormModal
            mode="add"
            isOpen={isOpen}
            onClose={onClose}
            onSuccess={onAdd}
        />
    );
}
