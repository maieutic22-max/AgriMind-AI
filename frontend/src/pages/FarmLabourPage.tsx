import React from 'react';
import { FarmLabourManagement } from '../modules/labour/FarmLabourManagement';

export const FarmLabourPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <FarmLabourManagement />
    </div>
  );
};

export default FarmLabourPage;
