import React from 'react';
import { InventoryManagement } from '../modules/inventory/InventoryManagement';

export const InventoryPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <InventoryManagement />
    </div>
  );
};

export default InventoryPage;
