package com.revcheck.subscription;

import com.revcheck.organization.NotificationService;
import com.revcheck.security.Role;
import com.revcheck.subscription.entity.Plan;
import com.revcheck.subscription.entity.Subscription;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

class TrialReminderTest {
    @Test void eachMilestoneIsSentOnceAndOnlyToWorkspaceManagers() {
        var subs = mock(SubscriptionRepository.class);
        var plans = mock(PlanRepository.class);
        var notifications = mock(NotificationService.class);
        var service = new SubscriptionService(null, subs, plans, mock(BillingRecordRepository.class),
                null, null, null, null, notifications, null);
        var trial = new Subscription();
        UUID org = UUID.randomUUID();
        trial.setOrganizationId(org);
        trial.setPlanId(UUID.randomUUID());
        var plan = new Plan();
        plan.setCode("FREE");
        when(plans.findById(trial.getPlanId())).thenReturn(Optional.of(plan));
        when(subs.findByStatus("TRIALING")).thenReturn(List.of(trial));
        trial.setTrialEndsAt(Instant.now().plusSeconds(4 * 86400));
        service.generateBilling();
        verifyNoInteractions(notifications);
        for (int days : List.of(3, 2, 1)) {
            trial.setTrialEndsAt(Instant.now().plusSeconds(days * 86400L));
            service.generateBilling();
            service.generateBilling();
            assertEquals(days == 1 ? 1 : 3, trial.getReminderDays());
        }
        var audience = NotificationService.roles(Role.OWNER, Role.ADMIN);
        verify(notifications, times(2)).pushRoles(eq(org), eq(audience), eq("TRIAL_REMINDER"),
                anyString(), anyString(), eq("/settings/subscription"));
        trial.setTrialEndsAt(Instant.now().minusSeconds(1));
        service.generateBilling();
        assertEquals("EXPIRED", trial.getStatus());
        verify(notifications).pushRoles(eq(org), eq(audience), eq("TRIAL_EXPIRED"),
                anyString(), anyString(), eq("/settings/subscription"));
        verifyNoMoreInteractions(notifications);
    }
}
