import React from 'react';
import { HarvestManagement } from '../modules/harvest/HarvestManagement';

export const HarvestManagementPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <HarvestManagement />
    </div>
  );
};

export default HarvestManagementPage;
