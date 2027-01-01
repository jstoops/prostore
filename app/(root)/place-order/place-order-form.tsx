'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Loader } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { createOrder } from '@/lib/actions/order.actions';

const PlaceOrderForm = () => {
  const router = useRouter();
  const { toast } = useToast();
  const [isPlacing, setIsPlacing] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsPlacing(true);

    try {
      const res = await createOrder();

      if (!res.success) {
        toast({ variant: 'destructive', description: res.message });
        setIsPlacing(false);
      }

      // The button stays busy until the order's page opens
      if (res.redirectTo) router.push(res.redirectTo);
    } catch {
      // The order may have been placed before the connection was lost
      toast({
        variant: 'destructive',
        description:
          'No answer from the shop. Please check your orders before you order again',
      });
      setIsPlacing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className='w-full'>
      <Button disabled={isPlacing} className='w-full'>
        {isPlacing ? (
          <Loader className='w-4 h-4 animate-spin' />
        ) : (
          <Check className='w-4 h-4' />
        )}{' '}
        Place Order
      </Button>
    </form>
  );
};

export default PlaceOrderForm;
