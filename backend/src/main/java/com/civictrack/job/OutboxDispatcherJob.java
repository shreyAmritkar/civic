package com.civictrack.job;

import com.civictrack.service.OutboxService;
import org.jobrunr.jobs.annotations.Job;
import org.springframework.stereotype.Component;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

@Component
public class OutboxDispatcherJob {
    private final OutboxService outbox;

    private static final Logger log =
            LoggerFactory.getLogger(OutboxDispatcherJob.class);

    public OutboxDispatcherJob(OutboxService o) {
        outbox = o;
    }

    @Job(name = "Dispatch outbox events")
    public void run() {
        long start = System.nanoTime();
        int count = outbox.dispatch();
        long elapsed = (System.nanoTime() - start) / 1_000_000;
        log.info("Dispatched {} outbox events in {} ms", count, elapsed);
    }
}